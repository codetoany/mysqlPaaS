package docker

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"syscall"
	"time"

	"strconv"
	"strings"

	"github.com/docker/docker/api/types"
	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/api/types/image"
	"github.com/docker/docker/api/types/network"
	"github.com/docker/docker/client"
	"github.com/docker/docker/pkg/stdcopy"
	"github.com/docker/go-connections/nat"
)

// ContainerConfig 容器配置
type ContainerConfig struct {
	Name    string
	Image   string
	CPU     int64 // CPU核心数 (1000 = 1核)
	Memory  int64 // 内存字节
	Env     []string
	Ports   map[string]string // 容器端口:宿主机端口
	Network string            // 容器网络
}

// CreateAndStartContainer 创建并启动容器，返回 (容器ID, 宿主机端口, 错误)
func CreateAndStartContainer(ctx context.Context, config *ContainerConfig) (string, int, error) {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return "", 0, fmt.Errorf("failed to create docker client: %w", err)
	}
	defer cli.Close()

	// 检查镜像是否存在，不存在则拉取
	_, _, err = cli.ImageInspectWithRaw(ctx, config.Image)
	if err != nil {
		fmt.Printf("Pulling image %s...\n", config.Image)
		reader, err := cli.ImagePull(ctx, config.Image, image.PullOptions{})
		if err != nil {
			return "", 0, fmt.Errorf("failed to pull image: %w", err)
		}
		defer reader.Close()
		io.Copy(os.Stdout, reader)
	}

	// 端口绑定配置
	exposedPorts := nat.PortSet{}
	portBindings := nat.PortMap{}

	for port, hostPort := range config.Ports {
		p := nat.Port(port + "/tcp")
		exposedPorts[p] = struct{}{}
		portBindings[p] = []nat.PortBinding{
			{
				HostIP:   "0.0.0.0",
				HostPort: hostPort,
			},
		}
	}

	// 容器配置
	fmt.Printf("DEBUG DOCKER: Creating container %s with Env: %v\n", config.Name, config.Env)
	containerCfg := &container.Config{
		Image:        config.Image,
		Env:          config.Env,
		ExposedPorts: exposedPorts,
	}

	// 宿主机配置 (资源限制等)
	hostCfg := &container.HostConfig{
		PortBindings: portBindings,
		Resources: container.Resources{
			NanoCPUs: config.CPU * 1e9, // 1核心 = 1e9 纳核心
			Memory:   config.Memory,    // 字节
		},
	}

	// 网络配置
	var networkingConfig *network.NetworkingConfig
	if config.Network != "" {
		networkingConfig = &network.NetworkingConfig{
			EndpointsConfig: map[string]*network.EndpointSettings{
				config.Network: {},
			},
		}
	}

	// 创建容器
	resp, err := cli.ContainerCreate(ctx, containerCfg, hostCfg, networkingConfig, nil, config.Name)
	if err != nil {
		return "", 0, fmt.Errorf("failed to create container: %w", err)
	}

	// 启动容器
	if err := cli.ContainerStart(ctx, resp.ID, container.StartOptions{}); err != nil {
		// 如果启动失败，尝试删除已创建的容器
		cli.ContainerRemove(ctx, resp.ID, container.RemoveOptions{Force: true})
		return "", 0, fmt.Errorf("failed to start container: %w", err)
	}

	// 获取实际分配的端口
	inspect, err := cli.ContainerInspect(ctx, resp.ID)
	if err != nil {
		return resp.ID, 0, fmt.Errorf("failed to inspect container: %w", err)
	}

	var hostPort int
	// 获取 3306 端口映射
	if bindings, ok := inspect.NetworkSettings.Ports["3306/tcp"]; ok && len(bindings) > 0 {
		if p, err := strconv.Atoi(bindings[0].HostPort); err == nil {
			hostPort = p
		}
	}

	return resp.ID, hostPort, nil
}

// StopAndRemoveContainer 停止并删除容器
func StopAndRemoveContainer(ctx context.Context, containerID string) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return err
	}
	defer cli.Close()

	cli.ContainerStop(ctx, containerID, container.StopOptions{})
	return cli.ContainerRemove(ctx, containerID, container.RemoveOptions{Force: true})
}

// StartContainer 启动容器
func StartContainer(ctx context.Context, containerID string) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return err
	}
	defer cli.Close()
	return cli.ContainerStart(ctx, containerID, container.StartOptions{})
}

// StopContainer 停止容器
func StopContainer(ctx context.Context, containerID string) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return err
	}
	defer cli.Close()
	return cli.ContainerStop(ctx, containerID, container.StopOptions{})
}

// RestartContainer 重启容器
func RestartContainer(ctx context.Context, containerID string) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return err
	}
	defer cli.Close()
	return cli.ContainerRestart(ctx, containerID, container.StopOptions{})
}

// UpdateContainerResources 更新容器资源限制（CPU和内存）
func UpdateContainerResources(ctx context.Context, containerID string, cpuCores int64, memoryBytes int64) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return err
	}
	defer cli.Close()

	// 使用 NanoCPUs 方式（与容器创建时一致）
	// 1核心 = 1e9 纳核心
	updateConfig := container.UpdateConfig{
		Resources: container.Resources{
			Memory:   memoryBytes,
			NanoCPUs: cpuCores * 1e9,
		},
	}

	_, err = cli.ContainerUpdate(ctx, containerID, updateConfig)
	return err
}

// ContainerStats 容器资源统计
type ContainerStats struct {
	CPUUsage    float64 // 百分比
	MemoryUsage int64   // 字节
	MemoryLimit int64   // 字节
	DiskUsage   int64   // 字节 (已用)
	DiskTotal   int64   // 字节 (总量)
}

// GetContainerStats 获取容器实时性能指标
func GetContainerStats(ctx context.Context, containerID string) (*ContainerStats, error) {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		fmt.Printf("Error creating Docker client: %v\n", err)
		return nil, fmt.Errorf("failed to create docker client: %w", err)
	}
	defer cli.Close()

	// 验证容器是否存在
	_, err = cli.ContainerInspect(ctx, containerID)
	if err != nil {
		fmt.Printf("Error inspecting container %s: %v\n", containerID, err)
		return nil, fmt.Errorf("container not found or inaccessible: %w", err)
	}

	// 第一次采样
	s1, err := cli.ContainerStats(ctx, containerID, false)
	if err != nil {
		fmt.Printf("Error getting first stats sample for container %s: %v\n", containerID, err)
		return nil, fmt.Errorf("failed to get container stats (first sample): %w", err)
	}
	var v1 types.StatsJSON
	if err := json.NewDecoder(s1.Body).Decode(&v1); err != nil {
		s1.Body.Close()
		fmt.Printf("Error decoding first stats sample for container %s: %v\n", containerID, err)
		return nil, fmt.Errorf("failed to decode stats (first sample): %w", err)
	}
	s1.Body.Close()

	// 间隔一小段时间进行第二次采样，以获得有效的 CPU 差值
	time.Sleep(100 * time.Millisecond)

	s2, err := cli.ContainerStats(ctx, containerID, false)
	if err != nil {
		fmt.Printf("Error getting second stats sample for container %s: %v\n", containerID, err)
		return nil, fmt.Errorf("failed to get container stats (second sample): %w", err)
	}
	defer s2.Body.Close()

	var v2 types.StatsJSON
	if err := json.NewDecoder(s2.Body).Decode(&v2); err != nil {
		fmt.Printf("Error decoding second stats sample for container %s: %v\n", containerID, err)
		return nil, fmt.Errorf("failed to decode stats (second sample): %w", err)
	}

	res := &ContainerStats{}

	// CPU 计算逻辑 (Docker 推荐公式: (cpu_delta / system_delta) * number_cpus * 100.0)
	cpuDelta := float64(v2.CPUStats.CPUUsage.TotalUsage) - float64(v1.CPUStats.CPUUsage.TotalUsage)
	systemDelta := float64(v2.CPUStats.SystemUsage) - float64(v1.CPUStats.SystemUsage)

	if systemDelta > 0.0 && cpuDelta > 0.0 {
		// 注意：v1.CPUStats.CPUUsage.PercpuUsage 在某些驱动下可能为空，可以使用 OnlineCPUs
		numCPUs := float64(v2.CPUStats.OnlineCPUs)
		if numCPUs == 0 {
			numCPUs = float64(len(v2.CPUStats.CPUUsage.PercpuUsage))
		}
		if numCPUs == 0 {
			numCPUs = 1
		}
		res.CPUUsage = (cpuDelta / systemDelta) * numCPUs * 100.0
	}

	// 内存
	res.MemoryUsage = int64(v2.MemoryStats.Usage)
	res.MemoryLimit = int64(v2.MemoryStats.Limit)

	fmt.Printf("[Docker Stats] Container %s: MemoryUsage=%d, MemoryLimit=%d\n",
		containerID[:12], res.MemoryUsage, res.MemoryLimit)

	// 磁盘
	diskUsage, diskTotal, err := GetContainerDiskUsage(ctx, containerID)
	if err == nil {
		res.DiskUsage = diskUsage
		res.DiskTotal = diskTotal
	}

	return res, nil
}

// GetContainerDiskUsage 获取容器 MySQL 数据目录实际使用量 (通过 du -sb /var/lib/mysql)
func GetContainerDiskUsage(ctx context.Context, containerID string) (int64, int64, error) {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return 0, 0, err
	}
	defer cli.Close()

	// 使用 du -sb 获取 MySQL 数据目录的实际使用量（字节）
	execConfig := container.ExecOptions{
		Cmd:          []string{"du", "-sb", "/var/lib/mysql"},
		AttachStdout: true,
		AttachStderr: true,
	}
	execIDResp, err := cli.ContainerExecCreate(ctx, containerID, execConfig)
	if err != nil {
		return 0, 0, err
	}

	// 附加到 exec 实例并读取输出
	resp, err := cli.ContainerExecAttach(ctx, execIDResp.ID, container.ExecStartOptions{})
	if err != nil {
		return 0, 0, err
	}
	defer resp.Close()

	// 使用 stdcopy 解析 Docker stream（去除 header）
	var outBuf bytes.Buffer
	var errBuf bytes.Buffer
	_, err = stdcopy.StdCopy(&outBuf, &errBuf, resp.Reader)
	if err != nil {
		return 0, 0, err
	}

	outputStr := strings.TrimSpace(outBuf.String())
	// 典型输出: "210333178\t/var/lib/mysql"

	// 查找数字
	fields := strings.Fields(outputStr)
	for _, field := range fields {
		// 尝试解析为数字
		if usedBytes, err := strconv.ParseInt(field, 10, 64); err == nil && usedBytes > 0 {
			// 返回实际使用量，总量设为0（由调用方使用实例配置的存储配额）
			return usedBytes, 0, nil
		}
	}

	return 0, 0, fmt.Errorf("failed to parse du output: %s", outputStr)
}

// GetContainerInspect 获取容器详细信息
func GetContainerInspect(ctx context.Context, containerID string) (types.ContainerJSON, error) {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return types.ContainerJSON{}, err
	}
	defer cli.Close()

	return cli.ContainerInspect(ctx, containerID)
}

// GetContainerNetworkIP 获取容器在指定网络中的 IP 地址
func GetContainerNetworkIP(ctx context.Context, containerID string, networkName string) (string, error) {
	info, err := GetContainerInspect(ctx, containerID)
	if err != nil {
		return "", err
	}

	// 如果指定了网络名，尝试获取该网络的 IP
	if networkName != "" {
		if network, ok := info.NetworkSettings.Networks[networkName]; ok {
			return network.IPAddress, nil
		}
	}

	// 否则返回第一个网络的 IP
	for _, network := range info.NetworkSettings.Networks {
		if network.IPAddress != "" {
			return network.IPAddress, nil
		}
	}

	return "", fmt.Errorf("container %s has no network IP", containerID)
}

// ExecInContainer 在容器内执行命令并返回输出
func ExecInContainer(ctx context.Context, containerID string, cmd []string) ([]byte, error) {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return nil, err
	}
	defer cli.Close()

	execConfig := container.ExecOptions{
		Cmd:          cmd,
		AttachStdout: true,
		AttachStderr: true,
	}
	execIDResp, err := cli.ContainerExecCreate(ctx, containerID, execConfig)
	if err != nil {
		return nil, err
	}

	resp, err := cli.ContainerExecAttach(ctx, execIDResp.ID, container.ExecStartOptions{})
	if err != nil {
		return nil, err
	}
	defer resp.Close()

	defer resp.Close()

	var outBuf bytes.Buffer
	var errBuf bytes.Buffer

	// 使用 StdCopy 解复用 Docker 流 (分离 stdout 和 stderr 并去除 header)
	_, err = stdcopy.StdCopy(&outBuf, &errBuf, resp.Reader)
	if err != nil {
		return nil, fmt.Errorf("failed to copy output: %w", err)
	}

	// 如果 stderr 有内容，我们可以选择 log 出来或者合并，这里暂只返回 stdout，
	// 因为调用者通常只关心 stdout (如 stat, df)
	// 如果需要 stderr，可以考虑合并: outBuf.Write(errBuf.Bytes())

	if errBuf.Len() > 0 {
		fmt.Printf("Exec stderr: %s\n", errBuf.String())
	}

	// 检查命令退出码
	inspect, err := cli.ContainerExecInspect(ctx, execIDResp.ID)
	if err != nil {
		return outBuf.Bytes(), fmt.Errorf("failed to inspect exec: %w", err)
	}

	if inspect.ExitCode != 0 {
		errMsg := fmt.Sprintf("command exited with non-zero code: %d", inspect.ExitCode)
		if errBuf.Len() > 0 {
			errMsg += fmt.Sprintf(", stderr: %s", errBuf.String())
		}
		return outBuf.Bytes(), fmt.Errorf("%s", errMsg)
	}

	return outBuf.Bytes(), nil
}

// IsErrNotFound 检查错误是否为容器不存在
func IsErrNotFound(err error) bool {
	return client.IsErrNotFound(err)
}

// HostResources 宿主机资源信息
type HostResources struct {
	TotalCPU       int     // CPU 核数
	TotalMemoryGB  int64   // 总内存 GB
	TotalMemoryBytes int64 // 总内存字节
	UsedMemoryGB   int64   // 已用内存 GB
	TotalDiskGB    int64   // 总磁盘 GB
	TotalDiskBytes int64   // 总磁盘字节
	UsedDiskGB     int64   // 已用磁盘 GB
	UsedDiskBytes  int64   // 已用磁盘字节
	CPUUsage       float64 // CPU 使用率 %
	MemoryUsage    float64 // 内存使用率 %
	DiskUsage      float64 // 磁盘使用率 %
}

// GetHostResources 获取宿主机资源信息
func GetHostResources(ctx context.Context) (*HostResources, error) {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return nil, err
	}
	defer cli.Close()

	// 获取 Docker 信息（包含宿主机 CPU 和内存）
	info, err := cli.Info(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to get docker info: %w", err)
	}

	res := &HostResources{
		TotalCPU:         info.NCPU,
		TotalMemoryBytes: info.MemTotal,
		TotalMemoryGB:    info.MemTotal / (1024 * 1024 * 1024),
	}

	// 获取宿主机磁盘使用情况（通过 Docker 数据目录）
	diskUsage, err := cli.DiskUsage(ctx, types.DiskUsageOptions{})
	if err == nil {
		// 计算所有镜像、容器、卷的总使用量
		var totalUsed int64
		totalUsed += diskUsage.LayersSize
		if diskUsage.Images != nil {
			for _, img := range diskUsage.Images {
				totalUsed += img.Size
			}
		}
		if diskUsage.Containers != nil {
			for _, c := range diskUsage.Containers {
				totalUsed += c.SizeRw
			}
		}
		if diskUsage.Volumes != nil {
			for _, v := range diskUsage.Volumes {
				totalUsed += v.UsageData.Size
			}
		}
		res.UsedDiskBytes = totalUsed
		res.UsedDiskGB = totalUsed / (1024 * 1024 * 1024)
	}

	// 通过读取 /proc 获取更准确的系统资源使用情况
	// CPU 使用率
	cpuUsage, err := getHostCPUUsage()
	if err == nil {
		res.CPUUsage = cpuUsage
	}

	// 内存使用率
	memInfo, err := getHostMemoryInfo()
	if err == nil {
		res.UsedMemoryGB = (memInfo.total - memInfo.available) / (1024 * 1024 * 1024)
		if memInfo.total > 0 {
			res.MemoryUsage = float64(memInfo.total-memInfo.available) / float64(memInfo.total) * 100
		}
	}

	// 磁盘使用率（读取根分区）
	diskInfo, err := getHostDiskInfo()
	if err == nil {
		res.TotalDiskBytes = diskInfo.total
		res.TotalDiskGB = diskInfo.total / (1024 * 1024 * 1024)
		res.UsedDiskBytes = diskInfo.used
		res.UsedDiskGB = diskInfo.used / (1024 * 1024 * 1024)
		if diskInfo.total > 0 {
			res.DiskUsage = float64(diskInfo.used) / float64(diskInfo.total) * 100
		}
	}

	return res, nil
}

// getHostCPUUsage 获取宿主机 CPU 使用率
func getHostCPUUsage() (float64, error) {
	// 读取 /host/proc/stat 两次计算 CPU 使用率（挂载的宿主机 /proc）
	procPath := "/host/proc/stat"
	if _, err := os.Stat(procPath); os.IsNotExist(err) {
		procPath = "/proc/stat" // 回退到容器内的 /proc
	}

	read := func() (idle, total uint64, err error) {
		data, err := os.ReadFile(procPath)
		if err != nil {
			return 0, 0, err
		}
		lines := strings.Split(string(data), "\n")
		for _, line := range lines {
			if strings.HasPrefix(line, "cpu ") {
				fields := strings.Fields(line)
				if len(fields) < 5 {
					return 0, 0, fmt.Errorf("invalid /proc/stat format")
				}
				var values []uint64
				for _, f := range fields[1:] {
					v, _ := strconv.ParseUint(f, 10, 64)
					values = append(values, v)
					total += v
				}
				if len(values) >= 4 {
					idle = values[3] // idle 是第4个字段
				}
				return idle, total, nil
			}
		}
		return 0, 0, fmt.Errorf("cpu line not found")
	}

	idle1, total1, err := read()
	if err != nil {
		return 0, err
	}

	time.Sleep(100 * time.Millisecond)

	idle2, total2, err := read()
	if err != nil {
		return 0, err
	}

	idleDelta := float64(idle2 - idle1)
	totalDelta := float64(total2 - total1)

	if totalDelta == 0 {
		return 0, nil
	}

	return (1 - idleDelta/totalDelta) * 100, nil
}

type memInfo struct {
	total     int64
	available int64
}

// getHostMemoryInfo 获取宿主机内存信息
func getHostMemoryInfo() (*memInfo, error) {
	procPath := "/host/proc/meminfo"
	if _, err := os.Stat(procPath); os.IsNotExist(err) {
		procPath = "/proc/meminfo"
	}

	data, err := os.ReadFile(procPath)
	if err != nil {
		return nil, err
	}

	info := &memInfo{}
	lines := strings.Split(string(data), "\n")
	for _, line := range lines {
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		value, _ := strconv.ParseInt(fields[1], 10, 64)
		value *= 1024 // KB to bytes

		switch fields[0] {
		case "MemTotal:":
			info.total = value
		case "MemAvailable:":
			info.available = value
		}
	}

	return info, nil
}

type diskInfo struct {
	total int64
	used  int64
}

// getHostDiskInfo 获取宿主机磁盘信息（根分区）
func getHostDiskInfo() (*diskInfo, error) {
	// 使用 syscall.Statfs 获取根分区信息
	// 注意：在容器内，"/" 是容器的根，但由于 overlay 文件系统，
	// 实际上反映的是宿主机的磁盘使用情况
	var stat syscall.Statfs_t
	err := syscall.Statfs("/", &stat)
	if err != nil {
		return nil, err
	}

	total := int64(stat.Blocks) * int64(stat.Bsize)
	free := int64(stat.Bfree) * int64(stat.Bsize)
	used := total - free

	return &diskInfo{
		total: total,
		used:  used,
	}, nil
}

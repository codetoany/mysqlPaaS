package docker

import (
	"archive/tar"
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/client"
)

// CopyFileToContainer 从宿主机复制文件到容器
// hostPath: 宿主机文件路径
// containerPath: 容器内目标路径
func CopyFileToContainer(ctx context.Context, containerID, hostPath, containerPath string) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return fmt.Errorf("failed to create docker client: %w", err)
	}
	defer cli.Close()

	// 读取宿主机文件
	fileData, err := os.ReadFile(hostPath)
	if err != nil {
		return fmt.Errorf("failed to read host file: %w", err)
	}

	// 创建tar归档
	pr, pw := io.Pipe()
	go func() {
		tw := tar.NewWriter(pw)
		defer tw.Close()
		defer pw.Close()

		header := &tar.Header{
			Name: filepath.Base(containerPath),
			Mode: 0644,
			Size: int64(len(fileData)),
		}
		if err := tw.WriteHeader(header); err != nil {
			pw.CloseWithError(err)
			return
		}
		if _, err := tw.Write(fileData); err != nil {
			pw.CloseWithError(err)
			return
		}
	}()

	// 复制到容器
	destDir := filepath.Dir(containerPath)
	err = cli.CopyToContainer(ctx, containerID, destDir, pr, container.CopyToContainerOptions{})
	if err != nil {
		return fmt.Errorf("failed to copy to container: %w", err)
	}

	return nil
}

// CopyFileFromContainer 从容器复制文件到宿主机
// containerPath: 容器内文件路径
// hostPath: 宿主机目标路径
func CopyFileFromContainer(ctx context.Context, containerID, containerPath, hostPath string) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return fmt.Errorf("failed to create docker client: %w", err)
	}
	defer cli.Close()

	// 从容器读取文件（返回tar格式）
	reader, _, err := cli.CopyFromContainer(ctx, containerID, containerPath)
	if err != nil {
		return fmt.Errorf("failed to copy from container: %w", err)
	}
	defer reader.Close()

	// 解析tar归档
	tarReader := tar.NewReader(reader)
	header, err := tarReader.Next()
	if err != nil {
		return fmt.Errorf("failed to read tar header: %w", err)
	}

	// 确保目标目录存在
	hostDir := filepath.Dir(hostPath)
	if err := os.MkdirAll(hostDir, 0755); err != nil {
		return fmt.Errorf("failed to create host directory: %w", err)
	}

	// 创建目标文件
	outFile, err := os.Create(hostPath)
	if err != nil {
		return fmt.Errorf("failed to create host file: %w", err)
	}
	defer outFile.Close()

	// 复制文件内容
	if header.Typeflag == tar.TypeReg {
		if _, err := io.Copy(outFile, tarReader); err != nil {
			return fmt.Errorf("failed to write file content: %w", err)
		}
	}

	return nil
}

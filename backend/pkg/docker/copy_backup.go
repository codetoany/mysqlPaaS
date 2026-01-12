package docker

import (
	"archive/tar"
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"github.com/docker/docker/client"
)

// CopyBackupFromBackendToTarget 从backend容器复制备份文件到目标容器
// 这解决了备份文件存储在Docker Volume中，无法从宿主机直接访问的问题
func CopyBackupFromBackendToTarget(ctx context.Context, backendContainer, targetContainer, backupPath, destPath string) error {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return fmt.Errorf("failed to create docker client: %w", err)
	}
	defer cli.Close()

	// 1. 从 backend 容器复制到宿主机临时文件
	tmpFile := filepath.Join(os.TempDir(), filepath.Base(backupPath))
	fmt.Printf("[CopyBackup] Copying from %s:%s to temp %s\n", backendContainer, backupPath, tmpFile)

	// 使用 Docker API 从容器复制文件
	reader, _, err := cli.CopyFromContainer(ctx, backendContainer, backupPath)
	if err != nil {
		return fmt.Errorf("failed to copy from backend container: %w", err)
	}
	defer reader.Close()

	// 解压tar流并提取文件
	tr := tar.NewReader(reader)
	var fileData []byte
	for {
		header, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return fmt.Errorf("failed to read tar header: %w", err)
		}

		// 读取文件内容
		if header.Typeflag == tar.TypeReg {
			data, err := io.ReadAll(tr)
			if err != nil {
				return fmt.Errorf("failed to read file from tar: %w", err)
			}
			fileData = data
			break
		}
	}

	if len(fileData) == 0 {
		return fmt.Errorf("no file data extracted from backend container")
	}

	// 写入宿主机临时文件
	err = os.WriteFile(tmpFile, fileData, 0644)
	if err != nil {
		return fmt.Errorf("failed to write temp file: %w", err)
	}
	defer os.Remove(tmpFile)

	fmt.Printf("[CopyBackup] Temp file size: %d bytes\n", len(fileData))

	// 2. 从宿主机临时文件复制到目标容器
	fmt.Printf("[CopyBackup] Copying from temp %s to %s:%s\n", tmpFile, targetContainer, destPath)
	err = CopyFileToContainer(ctx, targetContainer, tmpFile, destPath)
	if err != nil {
		return fmt.Errorf("failed to copy to target container: %w", err)
	}

	fmt.Printf("[CopyBackup] Successfully copied backup file\n")
	return nil
}

package handlers

import (
	"crypto/md5"
	"database/sql"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/dbaas/mysql-platform/internal/database"
	"github.com/dbaas/mysql-platform/internal/models"
	"github.com/dbaas/mysql-platform/pkg/response"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"

	_ "github.com/go-sql-driver/mysql"
)

// SlowQueryItem 慢查询项
type SlowQueryItem struct {
	ID           string  `json:"id"`
	SQLText      string  `json:"sqlText"`
	SQLDigest    string  `json:"sqlDigest"`
	ExecCount    int64   `json:"execCount"`
	AvgTime      float64 `json:"avgTime"`      // 平均耗时(ms)
	MaxTime      float64 `json:"maxTime"`      // 最大耗时(ms)
	TotalTime    float64 `json:"totalTime"`    // 总耗时(ms)
	AvgRowsSent  float64 `json:"avgRowsSent"`  // 平均返回行数
	AvgRowsExam  float64 `json:"avgRowsExam"`  // 平均扫描行数
	FirstSeen    string  `json:"firstSeen"`    // 首次出现时间
	LastSeen     string  `json:"lastSeen"`     // 最后出现时间
	DatabaseName string  `json:"databaseName"` // 数据库名
}

// SlowQueryDetail 慢查询详情
type SlowQueryDetail struct {
	SlowQueryItem
	FullSQL       string   `json:"fullSql"`
	ExampleSQL    string   `json:"exampleSql"`
	TableList     []string `json:"tableList"`
	Suggestions   []string `json:"suggestions"`
}

// GetSlowQueries 获取实例的慢查询列表
func GetSlowQueries(c *gin.Context) {
	instanceID := c.Param("id")
	
	// 获取查询参数
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("size", "10"))
	timeRange := c.DefaultQuery("timeRange", "today") // today, 7d, 30d
	orderBy := c.DefaultQuery("orderBy", "totalTime") // totalTime, avgTime, execCount

	// 验证实例
	instUUID, err := uuid.Parse(instanceID)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的实例ID")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, "id = ?", instUUID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "实例不存在")
		return
	}

	// 检查实例状态
	if instance.Status != "running" {
		response.Success(c, gin.H{
			"items":   []SlowQueryItem{},
			"total":   0,
			"message": "实例未运行，无法获取慢查询数据",
		})
		return
	}

	// 连接到MySQL实例
	dsn := fmt.Sprintf("root:%s@tcp(%s:%d)/performance_schema?timeout=5s&parseTime=true",
		instance.RootPassword, getContainerIP(instance.ContainerID), 3306)
	
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		response.Success(c, gin.H{
			"items":   []SlowQueryItem{},
			"total":   0,
			"message": "无法连接到数据库实例",
		})
		return
	}
	defer db.Close()

	db.SetConnMaxLifetime(10 * time.Second)
	db.SetMaxOpenConns(1)

	// 构建时间过滤条件
	var timeFilter string
	switch timeRange {
	case "7d":
		timeFilter = "AND LAST_SEEN >= DATE_SUB(NOW(), INTERVAL 7 DAY)"
	case "30d":
		timeFilter = "AND LAST_SEEN >= DATE_SUB(NOW(), INTERVAL 30 DAY)"
	default: // today
		timeFilter = "AND LAST_SEEN >= CURDATE()"
	}

	// 构建排序
	var orderClause string
	switch orderBy {
	case "avgTime":
		orderClause = "ORDER BY AVG_TIMER_WAIT DESC"
	case "execCount":
		orderClause = "ORDER BY COUNT_STAR DESC"
	default:
		orderClause = "ORDER BY SUM_TIMER_WAIT DESC"
	}

	// 查询慢查询统计 (从 events_statements_summary_by_digest)
	query := fmt.Sprintf(`
		SELECT 
			DIGEST,
			DIGEST_TEXT,
			SCHEMA_NAME,
			COUNT_STAR,
			AVG_TIMER_WAIT / 1000000 as AVG_TIME_MS,
			MAX_TIMER_WAIT / 1000000 as MAX_TIME_MS,
			SUM_TIMER_WAIT / 1000000 as TOTAL_TIME_MS,
			AVG_ROWS_SENT,
			AVG_ROWS_EXAMINED,
			FIRST_SEEN,
			LAST_SEEN
		FROM events_statements_summary_by_digest
		WHERE DIGEST IS NOT NULL 
		AND AVG_TIMER_WAIT > 1000000000
		%s
		%s
		LIMIT ? OFFSET ?
	`, timeFilter, orderClause)

	offset := (page - 1) * size
	rows, err := db.Query(query, size, offset)
	if err != nil {
		// 如果performance_schema查询失败，返回空数据
		response.Success(c, gin.H{
			"items":   []SlowQueryItem{},
			"total":   0,
			"message": "查询慢日志失败: " + err.Error(),
		})
		return
	}
	defer rows.Close()

	var items []SlowQueryItem
	for rows.Next() {
		var item SlowQueryItem
		var digest, digestText sql.NullString
		var schemaName sql.NullString
		var firstSeen, lastSeen sql.NullTime

		err := rows.Scan(
			&digest,
			&digestText,
			&schemaName,
			&item.ExecCount,
			&item.AvgTime,
			&item.MaxTime,
			&item.TotalTime,
			&item.AvgRowsSent,
			&item.AvgRowsExam,
			&firstSeen,
			&lastSeen,
		)
		if err != nil {
			continue
		}

		if digest.Valid {
			item.ID = digest.String[:8]
			item.SQLDigest = digest.String
		}
		if digestText.Valid {
			item.SQLText = truncateSQL(digestText.String, 200)
		}
		if schemaName.Valid {
			item.DatabaseName = schemaName.String
		}
		if firstSeen.Valid {
			item.FirstSeen = firstSeen.Time.Format("2006-01-02 15:04:05")
		}
		if lastSeen.Valid {
			item.LastSeen = lastSeen.Time.Format("2006-01-02 15:04:05")
		}

		items = append(items, item)
	}

	// 获取总数
	var total int
	countQuery := fmt.Sprintf(`
		SELECT COUNT(*) FROM events_statements_summary_by_digest
		WHERE DIGEST IS NOT NULL AND AVG_TIMER_WAIT > 1000000000 %s
	`, timeFilter)
	db.QueryRow(countQuery).Scan(&total)

	response.Success(c, gin.H{
		"items": items,
		"total": total,
		"page":  page,
		"size":  size,
	})
}

// GetSlowQueryDetail 获取慢查询详情
func GetSlowQueryDetail(c *gin.Context) {
	instanceID := c.Param("id")
	queryID := c.Param("queryId")

	// 验证实例
	instUUID, err := uuid.Parse(instanceID)
	if err != nil {
		response.Error(c, http.StatusBadRequest, "无效的实例ID")
		return
	}

	var instance models.Instance
	if err := database.DB.First(&instance, "id = ?", instUUID).Error; err != nil {
		response.Error(c, http.StatusNotFound, "实例不存在")
		return
	}

	if instance.Status != "running" {
		response.Error(c, http.StatusBadRequest, "实例未运行")
		return
	}

	// 连接到MySQL实例
	dsn := fmt.Sprintf("root:%s@tcp(%s:%d)/performance_schema?timeout=5s&parseTime=true",
		instance.RootPassword, getContainerIP(instance.ContainerID), 3306)
	
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		response.Error(c, http.StatusInternalServerError, "无法连接到数据库实例")
		return
	}
	defer db.Close()

	// 查询详情
	query := `
		SELECT 
			DIGEST,
			DIGEST_TEXT,
			SCHEMA_NAME,
			COUNT_STAR,
			AVG_TIMER_WAIT / 1000000 as AVG_TIME_MS,
			MAX_TIMER_WAIT / 1000000 as MAX_TIME_MS,
			SUM_TIMER_WAIT / 1000000 as TOTAL_TIME_MS,
			AVG_ROWS_SENT,
			AVG_ROWS_EXAMINED,
			FIRST_SEEN,
			LAST_SEEN,
			QUERY_SAMPLE_TEXT
		FROM events_statements_summary_by_digest
		WHERE DIGEST LIKE ?
		LIMIT 1
	`

	var detail SlowQueryDetail
	var digest, digestText, sampleText sql.NullString
	var schemaName sql.NullString
	var firstSeen, lastSeen sql.NullTime

	err = db.QueryRow(query, queryID+"%").Scan(
		&digest,
		&digestText,
		&schemaName,
		&detail.ExecCount,
		&detail.AvgTime,
		&detail.MaxTime,
		&detail.TotalTime,
		&detail.AvgRowsSent,
		&detail.AvgRowsExam,
		&firstSeen,
		&lastSeen,
		&sampleText,
	)

	if err != nil {
		response.Error(c, http.StatusNotFound, "未找到该慢查询记录")
		return
	}

	if digest.Valid {
		detail.ID = digest.String[:8]
		detail.SQLDigest = digest.String
	}
	if digestText.Valid {
		detail.SQLText = truncateSQL(digestText.String, 200)
		detail.FullSQL = digestText.String
	}
	if sampleText.Valid {
		detail.ExampleSQL = sampleText.String
	}
	if schemaName.Valid {
		detail.DatabaseName = schemaName.String
	}
	if firstSeen.Valid {
		detail.FirstSeen = firstSeen.Time.Format("2006-01-02 15:04:05")
	}
	if lastSeen.Valid {
		detail.LastSeen = lastSeen.Time.Format("2006-01-02 15:04:05")
	}

	// 生成优化建议
	detail.Suggestions = generateSuggestions(detail)

	response.Success(c, detail)
}

// getContainerIP 获取容器IP
func getContainerIP(containerID string) string {
	// 使用docker网络，容器名或ID可以直接访问
	// 在同一docker网络中，可以通过容器ID访问
	return containerID[:12] // 使用容器ID短格式
}

// truncateSQL 截断SQL
func truncateSQL(sql string, maxLen int) string {
	if len(sql) <= maxLen {
		return sql
	}
	return sql[:maxLen] + "..."
}

// generateSuggestions 生成优化建议
func generateSuggestions(detail SlowQueryDetail) []string {
	var suggestions []string

	// 基于扫描行数的建议
	if detail.AvgRowsExam > 10000 {
		suggestions = append(suggestions, "扫描行数过多，建议检查是否缺少合适的索引")
	}

	// 基于返回行数与扫描行数比例的建议
	if detail.AvgRowsExam > 0 && detail.AvgRowsSent/detail.AvgRowsExam < 0.01 {
		suggestions = append(suggestions, "返回行数与扫描行数比例过低，建议优化WHERE条件或添加索引")
	}

	// 基于执行时间的建议
	if detail.AvgTime > 5000 {
		suggestions = append(suggestions, "平均执行时间超过5秒，建议分析执行计划并优化查询")
	}

	// 基于执行次数的建议
	if detail.ExecCount > 1000 && detail.AvgTime > 100 {
		suggestions = append(suggestions, "高频慢查询，优化后可显著提升整体性能")
	}

	if len(suggestions) == 0 {
		suggestions = append(suggestions, "暂无优化建议")
	}

	return suggestions
}

// generateSQLID 生成SQL ID
func generateSQLID(sql string) string {
	hash := md5.Sum([]byte(sql))
	return fmt.Sprintf("%x", hash)[:8]
}

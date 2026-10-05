package handler

import (
	"github.com/gin-gonic/gin"
	"trustnil-portal/services/api-gateway/internal/domain"
	"trustnil-portal/services/api-gateway/internal/errors"
	"trustnil-portal/services/api-gateway/internal/middleware"
)

// Helper function to safely extract current user with error handling
func getCurrentUser(c *gin.Context) (domain.User, *errors.AppError) {
	requestID, _ := c.Get("requestID")
	user, ok := middleware.CurrentUser(c)
	if !ok {
		return domain.User{}, errors.Unauthorized("user context not found", requestID.(string))
	}
	return user, nil
}

// Helper function to safely get route parameter
func getParam(c *gin.Context, paramName string) (string, *errors.AppError) {
	value := c.Param(paramName)
	if value == "" {
		requestID, _ := c.Get("requestID")
		return "", errors.ValidationError(paramName, paramName+" is required", requestID.(string))
	}
	return value, nil
}

// Helper function to safely get query parameter
func getQuery(c *gin.Context, paramName string, defaultValue string) string {
	value := c.Query(paramName)
	if value == "" {
		return defaultValue
	}
	return value
}

// Helper function to safely bind JSON with error handling
func bindJSON(c *gin.Context, obj interface{}) *errors.AppError {
	if err := c.BindJSON(obj); err != nil {
		requestID, _ := c.Get("requestID")
		return errors.ValidationError("body", "invalid request body format", requestID.(string))
	}
	return nil
}

// Helper function to respond with error
func respondError(c *gin.Context, appErr *errors.AppError) {
	c.JSON(appErr.StatusCode, appErr.ToResponse())
}

// Helper function to respond with success data
func respondSuccess(c *gin.Context, statusCode int, data interface{}) {
	c.JSON(statusCode, gin.H{"data": data})
}

// Helper function to respond with success message
func respondMessage(c *gin.Context, statusCode int, message string) {
	c.JSON(statusCode, gin.H{"message": message})
}

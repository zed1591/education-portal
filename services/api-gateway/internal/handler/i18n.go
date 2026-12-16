package handler

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
)

var languageCodePattern = regexp.MustCompile(`^[a-z]{2,8}$`)

func (h *Handler) Translations(c *gin.Context) {
	language := strings.ToLower(strings.TrimSpace(c.Param("language")))
	if !languageCodePattern.MatchString(language) {
		RespondBadRequest(c, "invalid language code")
		return
	}

	c.JSON(http.StatusOK, h.store.Translations(language))
}

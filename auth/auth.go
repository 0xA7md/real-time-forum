package auth

import (
	"log"

	"github.com/google/uuid"
)

func GenerateToken() string {
	uuid, err := uuid.NewRandom()
	if err != nil {
		log.Printf("failed to generate uuid token: %v", err)
	}

	return uuid.String()
}

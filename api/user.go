package api

import (
	"encoding/json"
	"net/http"
	"real-time-forum/db"
)

type UserCheckInput struct {
	Identifier string `json:"identifier"`
	Password   string `json:"password"`
}

type UserCheckResponse struct {
	Nickname string `json:"nickname"`
}

// UserCheck validates user credentials and returns their nickname
// Used by frontend to check if user is already logged in elsewhere
func UserCheck(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var input UserCheckInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	// Validate user
	if err := db.CheckUser(input.Identifier, input.Password); err != nil {
		http.Error(w, "Invalid credentials", http.StatusUnauthorized)
		return
	}

	// Get user nickname
	nickname, err := db.GetNicknameByIdentifier(input.Identifier)
	if err != nil {
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(UserCheckResponse{Nickname: nickname})
}

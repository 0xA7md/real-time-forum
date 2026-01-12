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

func UserMe(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	u, err := db.GetUserByID(userID)
	if err != nil {
		http.Error(w, "Failed to load user", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{
		"id":         u.User_ID,
		"nickname":   u.Nickname,
		"email":      u.Email,
		"age":        u.Age,
		"gender":     u.Gender,
		"first_name": u.FirstName,
		"last_name":  u.LastName,
	})
}

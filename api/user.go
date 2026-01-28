package api

import (
	"encoding/json"
	"net/http"

	"real-time-forum/db"
)

func UserMe(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	viewerID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Security/feature choice: only allow the authenticated user to view their own profile.
	// Ignore any query params like userId/nickname.
	targetUser, err := db.GetUserByID(viewerID)

	if err != nil {
		http.Error(w, "Failed to load user", http.StatusInternalServerError)
		return
	}

	online := liveUserOnline(targetUser.User_ID)

	response := map[string]any{
		"id":         targetUser.User_ID,
		"nickname":   targetUser.Nickname,
		"email":      targetUser.Email,
		"age":        targetUser.Age,
		"gender":     targetUser.Gender,
		"first_name": targetUser.FirstName,
		"last_name":  targetUser.LastName,
		"is_self":    true,
		"online":     online,
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(response)
}

// simplifyUsers keeps only the safe fields for frontend list rendering.
func simplifyUsers(users []db.User) []map[string]any {
	result := make([]map[string]any, 0, len(users))
	for _, u := range users {
		result = append(result, map[string]any{
			"id":       u.User_ID,
			"nickname": u.Nickname,
		})
	}
	return result
}



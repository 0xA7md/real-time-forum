package api

import (
	"encoding/json"
	"net/http"
	"strconv"

	"real-time-forum/db"
)

type UserCheckInput struct {
	Identifier string `json:"identifier"`
	Password   string `json:"password"`
}

type UserCheckResponse struct {
	Nickname        string `json:"nickname"`
	AlreadyLoggedIn bool   `json:"alreadyLoggedIn"`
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

	identifier := input.Identifier
	userID, err := db.GetUserIDByIdentifier(identifier)
	if err != nil || userID <= 0 {
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	active, err := db.HasActiveSessionForUser(userID)
	if err != nil {
		http.Error(w, "Server error", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(UserCheckResponse{Nickname: nickname, AlreadyLoggedIn: active})
}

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

	// Determine which profile to fetch: explicit userId/nickname or the current user
	q := r.URL.Query()
	userIDParam := q.Get("userId")
	nickParam := q.Get("nickname")

	var targetUser *db.User
	if userIDParam != "" {
		id, parseErr := strconv.Atoi(userIDParam)
		if parseErr != nil || id <= 0 {
			http.Error(w, "Invalid user id", http.StatusBadRequest)
			return
		}
		targetUser, err = db.GetUserByID(id)
	} else if nickParam != "" {
		targetUser, err = db.GetUserByNickname(nickParam)
	} else {
		targetUser, err = db.GetUserByID(viewerID)
	}

	if err != nil {
		http.Error(w, "Failed to load user", http.StatusInternalServerError)
		return
	}

	followersCount, _ := db.FollowersCount(targetUser.User_ID)
	followingCount, _ := db.FollowingCount(targetUser.User_ID)
	isFollowing := false
	if targetUser.User_ID != viewerID {
		isFollowing, _ = db.IsFollowing(viewerID, targetUser.User_ID)
	}

	followersList, _ := db.FollowersList(targetUser.User_ID)
	followingList, _ := db.FollowingList(targetUser.User_ID)
	posts, _ := db.GetPostsByUserID(targetUser.User_ID)
	online := liveUserOnline(targetUser.User_ID)

	response := map[string]any{
		"id":              targetUser.User_ID,
		"nickname":        targetUser.Nickname,
		"email":           targetUser.Email,
		"age":             targetUser.Age,
		"gender":          targetUser.Gender,
		"first_name":      targetUser.FirstName,
		"last_name":       targetUser.LastName,
		"followers_count": followersCount,
		"following_count": followingCount,
		"is_self":         targetUser.User_ID == viewerID,
		"is_following":    isFollowing,
		"online":          online,
		"followers":       simplifyUsers(followersList),
		"following":       simplifyUsers(followingList),
		"posts":           simplifyPosts(posts),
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

func simplifyPosts(posts []db.Post) []map[string]any {
	result := make([]map[string]any, 0, len(posts))
	for _, p := range posts {
		likes, dislikes, _ := db.GetReactionCounts(p.PostID)
		result = append(result, map[string]any{
			"id":             p.PostID,
			"user_id":        p.UserID,
			"nickname":       p.Nickname,
			"title":          p.Title,
			"content":        p.Content,
			"category":       p.Category,
			"created_at":     p.CreatedAt,
			"likes":          likes,
			"dislikes":       dislikes,
			"comments_count": p.CommentsCount,
		})
	}
	return result
}

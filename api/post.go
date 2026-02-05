package api

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"unicode/utf8"

	"real-time-forum/db"
)

func CreatePost(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	type PostInput struct {
		Title    string `json:"title"`
		Content  string `json:"content"`
		Category string `json:"category"`
	}

	var input PostInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		log.Println("JSON decode error:", err)
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	// Get user ID from session
	userID, err := db.GetUserID(r)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Quick guardrails (DB enforces these too).
	input.Title = strings.TrimSpace(input.Title)
	input.Category = strings.TrimSpace(input.Category)
	if strings.ContainsAny(input.Title, "<>") || strings.ContainsAny(input.Content, "<>") {
		http.Error(w, "HTML tags are not allowed", http.StatusBadRequest)
		return
	}
	if input.Title == "" {
		http.Error(w, "title is required", http.StatusBadRequest)
		return
	}
	if utf8.RuneCountInString(input.Title) > 50 {
		http.Error(w, "title must be 50 characters or less", http.StatusBadRequest)
		return
	}
	if strings.TrimSpace(input.Content) == "" {
		http.Error(w, "the post is empty", http.StatusBadRequest)
		return
	}
	if utf8.RuneCountInString(input.Content) > 5000 {
		http.Error(w, "content must be 5000 characters or less", http.StatusBadRequest)
		return
	}

	// Create the post
	err = db.AddPost(userID, input.Title, input.Content, input.Category)
	if err != nil {
		log.Println("Post creation error:", err)
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Get the newly created post to broadcast
	posts, err := db.GetAllPosts()
	var newPost interface{}
	if err == nil && len(posts) > 0 {
		newPost = posts[0] // Most recent post is first
	}

	// Broadcast new post to all connected clients via WebSocket
	publish(wsMessage{
		Type: "post_created",
		Post: newPost,
	})

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]string{"message": "Post created successfully"})
}

func GetPosts(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	posts, err := db.GetAllPosts()
	if err != nil {
		log.Println("Failed to get posts:", err)
		http.Error(w, "Failed to fetch posts", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(posts)
}

func SessionStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := db.GetUserID(r)
	if err != nil || userID <= 0 {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	u, err := db.GetUserByID(userID)
	if err != nil {
		http.Error(w, "Failed to load user", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(map[string]any{
		"authenticated": true,
		"userId":        userID,
		"user": map[string]any{
			"id":         u.User_ID,
			"nickname":   u.Nickname,
			"email":      u.Email,
			"age":        u.Age,
			"gender":     u.Gender,
			"first_name": u.FirstName,
			"last_name":  u.LastName,
		},
	})
}

package api

import (
	"encoding/json"
	"net/http"
	"real-time-forum/db"

)

type LoginInput struct {
	Identifier string `json:"identifier"` // nickname or email
	Password   string `json:"password"`
}

func Login(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var input LoginInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	// Validate user
	if err := db.CheckUser(input.Identifier, input.Password); err != nil {
		http.Error(w, "Invalid credentials", http.StatusUnauthorized)
		return
	}

	// Delete old sessions (optional but good)
	db.DeletePastSessions(input.Identifier)

	// Create new session
	sessionCookie, err := db.AddSession(input.Identifier)
	if err != nil {
		http.Error(w, "Server error ", http.StatusInternalServerError)
		return
	}

	// Set cookie
	http.SetCookie(w, &sessionCookie)

	// Success
	w.WriteHeader(http.StatusOK)
}

// Logout removes the session cookie
func Logout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Capture user before invalidating session so we can drop live sockets.
	uid, _ := db.GetUserID(r)

	cookie, err := r.Cookie("Session_Token")
	if err == nil {
		// Invalidate server-side session
		db.DeleteSession(cookie.Value)
	}

	// Drop any active WebSocket connections for this user so presence flips offline immediately.
	if uid > 0 {
		hub.disconnectUser(uid)
	}

	// Clear session cookie by setting MaxAge to -1
	clearCookie := &http.Cookie{
		Name:   "Session_Token",
		Value:  "",
		MaxAge: -1,
		Path:   "/",
	}
	http.SetCookie(w, clearCookie)

	w.WriteHeader(http.StatusOK)
}




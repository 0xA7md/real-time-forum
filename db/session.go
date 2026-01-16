package db

import (
	"errors"
	"log"
	"net/http"
	"real-time-forum/auth"
	"time"
)

func AddSession(identifier string) (http.Cookie, error) {
	var userID int

	err := DB.QueryRow(
		`SELECT User_ID FROM users WHERE Email = ? OR Nickname = ?`,
		identifier, identifier,
	).Scan(&userID)

	if err != nil {
		log.Println("Could not create session token:", err)
		return http.Cookie{}, err
	}

	token := auth.GenerateToken()
	created := time.Now()
	expires := time.Now().Add(24 * time.Hour)

	_, err = DB.Exec(
		`INSERT INTO sessions (Valid, User_ID, Session_Token, Created_At, Expires_At)
		 VALUES (true, ?, ?, ?, ?)`,
		userID, token, created, expires,
	)
	if err != nil {
		log.Println("INSERT ERROR:", err)
		return http.Cookie{}, errors.New("database insert error")
	}

	cookie := http.Cookie{
		Name:     "Session_Token",
		Value:    token,
		Expires:  expires,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	}

	return cookie, nil
}

// GetUserIDByIdentifier resolves a user id from email or nickname.
func GetUserIDByIdentifier(identifier string) (int, error) {
	var userID int
	err := DB.QueryRow(
		`SELECT User_ID FROM users WHERE Email = ? OR Nickname = ?`,
		identifier, identifier,
	).Scan(&userID)
	if err != nil {
		return 0, err
	}
	return userID, nil
}

// HasActiveSessionForUser returns true if the user currently has any valid, unexpired session.
func HasActiveSessionForUser(userID int) (bool, error) {
	if userID <= 0 {
		return false, nil
	}

	var count int
	err := DB.QueryRow(`
		SELECT COUNT(1)
		FROM sessions
		WHERE User_ID = ? AND Valid = 1 AND Expires_At > ?
	`, userID, time.Now()).Scan(&count)
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

// ValidSessionForUser returns true if the token belongs to the user and is valid + unexpired.
func ValidSessionForUser(token string, userID int) bool {
	if token == "" || userID <= 0 {
		return false
	}

	var expiry time.Time
	var valid bool
	err := DB.QueryRow(
		`SELECT Expires_At, Valid FROM sessions WHERE Session_Token = ? AND User_ID = ?`,
		token, userID,
	).Scan(&expiry, &valid)
	if err != nil {
		return false
	}
	return valid && time.Now().Before(expiry)
}

func DeleteSession(value string) {
	_, err := DB.Exec("UPDATE sessions SET Valid = false WHERE Session_Token = ?",
		value)
	if err != nil {
		log.Println("session delete error:", err)
	}
}
func DeletePastSessions(identifier string) {
	var userID int

	err := DB.QueryRow(
		`SELECT User_ID FROM users WHERE Email = ? OR Nickname = ?`,
		identifier, identifier,
	).Scan(&userID)

	if err != nil {
		log.Println("Could not delete past sessions:", err)
		return
	}

	_, err = DB.Exec(
		`UPDATE sessions SET Valid = false WHERE User_ID = ?`,
		userID,
	)
	if err != nil {
		log.Println("past sessions delete error:", err)
	}
}

func ValidSession(value string) bool {
	var expiry time.Time
	var valid bool

	err := DB.QueryRow(
		`SELECT Expires_At, Valid FROM sessions WHERE Session_Token = ?`,
		value,
	).Scan(&expiry, &valid)

	if err != nil {
		log.Println("error fetching session token:", err)
		return false
	}

	return valid && time.Now().Before(expiry)
}

// IsUserOnline returns true if the user has any valid, unexpired session.
func IsUserOnline(userID int) bool {
	if userID <= 0 {
		return false
	}

	var count int
	err := DB.QueryRow(`
		SELECT COUNT(1)
		FROM sessions
		WHERE User_ID = ? AND Valid = 1 AND Expires_At > ?
	`, userID, time.Now()).Scan(&count)
	if err != nil {
		log.Println("IsUserOnline query error:", err)
		return false
	}
	return count > 0
}

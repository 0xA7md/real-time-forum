package db

import (
	"errors"
	"real-time-forum/auth"
	"log"
	"net/http"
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

	DeletePastSessions(identifier)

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


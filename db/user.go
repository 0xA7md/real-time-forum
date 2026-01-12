package db

import (
	"errors"
	"log"
	"net/http"

	"golang.org/x/crypto/bcrypt"
)

type User struct {
	User_ID   int
	Nickname  string
	Email     string
	Password  string
	Age       int
	Gender    string
	FirstName string
	LastName  string
}

func AddUser(nickname, email, password string, age int, gender, firstName, lastName string) error {

	if nickname == "" || email == "" || password == "" {
		return errors.New("nickname, email, and password are required")
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		log.Println("password hash error:", err)
		return errors.New("failed to secure password")
	}

	_, err = DB.Exec(`
		INSERT INTO users (nickname, email, password, age, gender, first_name, last_name)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, nickname, email, hashedPassword, age, gender, firstName, lastName)
	if err != nil {
		log.Println("insert user error:", err)
		return errors.New("failed to create user")
	}

	return nil
}

func CheckUser(identifier, password string) error {
	var hashedPassword []byte

	err := DB.QueryRow(
		"SELECT password FROM users WHERE email = ? OR nickname = ?",
		identifier, identifier,
	).Scan(&hashedPassword)

	if err != nil {
		return errors.New("invalid credentials")
	}

	if bcrypt.CompareHashAndPassword(hashedPassword, []byte(password)) != nil {
		return errors.New("invalid credentials")
	}

	return nil
}

func GetUserID(r *http.Request) (int, error) {
	cookie, err := r.Cookie("Session_Token")
	if err != nil {
		log.Println("No session cookie found:", err)
		return -1, err
	}

	var userID int
	err = DB.QueryRow("SELECT User_ID FROM sessions WHERE Session_Token = ?", cookie.Value).Scan(&userID)
	if err != nil {
		log.Println("Session query error:", err)
		return -1, err
	}

	if ValidSession(cookie.Value) {
		return userID, nil
	} else {
		return -1, errors.New("invalid session")
	}
}

// GetNicknameByIdentifier retrieves the nickname for a user by email or nickname
func GetNicknameByIdentifier(identifier string) (string, error) {
	var nickname string
	err := DB.QueryRow(
		"SELECT nickname FROM users WHERE email = ? OR nickname = ?",
		identifier, identifier,
	).Scan(&nickname)
	if err != nil {
		return "", errors.New("user not found")
	}
	return nickname, nil
}

package api

import (
	"encoding/json"
	"log"
	"net/http"

	"real-time-forum/db"
	"golang.org/x/crypto/bcrypt"
)

func Register(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	type RegisterInput struct {
		Nickname  string `json:"nickname"`
		Email     string `json:"email"`
		Password  string `json:"password"`
		Age       int    `json:"age"`
		Gender    string `json:"gender"`
		FirstName string `json:"firstName"`
		LastName  string `json:"lastName"`
	}

	var input RegisterInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		log.Println("JSON decode error:", err)
		http.Error(w, "Bad request", http.StatusBadRequest)
		return
	}

	hash, _ := bcrypt.GenerateFromPassword([]byte(input.Password), 12)

	_, err := db.DB.Exec(
		"INSERT INTO users(nickname, email, password, age, gender, first_name, last_name) VALUES(?,?,?,?,?,?,?)",
		input.Nickname,
		input.Email,
		hash,
		input.Age,
		input.Gender,
		input.FirstName,
		input.LastName,
	)

	if err != nil {
		http.Error(w, "User exists", http.StatusBadRequest)
		return
	}

	w.WriteHeader(http.StatusCreated)
}

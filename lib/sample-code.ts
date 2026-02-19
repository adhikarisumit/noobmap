import type { CodeFile } from "./code-parser";

export interface SampleProject {
  label: string;
  type: "single" | "multi";
  /** For single-file samples */
  code?: string;
  /** For multi-file samples */
  files?: CodeFile[];
}

export const SAMPLE_CODES: SampleProject[] = [
  {
    label: "React Component",
    type: "single",
    code: `import React from "react"
import { useState } from "react"
import { Button } from "./Button"
import { formatDate } from "../utils/date"

function Header({ title, onClose }) {
  return (
    <div className="header">
      <h1>{title}</h1>
      <Button onClick={onClose}>Close</Button>
    </div>
  )
}

function App() {
  const [count, setCount] = useState(0)
  const [name, setName] = useState("World")

  const handleClick = () => {
    setCount(count + 1)
  }

  const today = formatDate(new Date())

  return (
    <div>
      <Header title={name} onClose={handleClick} />
      <p>Hello {name}, count is {count}</p>
      <p>Today is {today}</p>
      <Button onClick={handleClick}>
        Clicked {count} times
      </Button>
    </div>
  )
}

export default App`,
  },
  {
    label: "API Handler",
    type: "single",
    code: `import { NextResponse } from "next/server"
import { db } from "../lib/database"
import { validateToken } from "../lib/auth"
import { formatError } from "../lib/utils"

async function getUser(userId) {
  const user = await db.query("SELECT * FROM users WHERE id = ?", userId)
  return user
}

async function updateUser(userId, data) {
  const result = await db.query("UPDATE users SET ? WHERE id = ?", data, userId)
  return result
}

export async function GET(request) {
  const token = request.headers.get("Authorization")
  const isValid = await validateToken(token)

  if (!isValid) {
    const error = formatError("Unauthorized")
    return NextResponse.json(error, { status: 401 })
  }

  const userId = request.url.searchParams.get("id")
  const user = await getUser(userId)

  return NextResponse.json(user)
}

export async function POST(request) {
  const token = request.headers.get("Authorization")
  const isValid = await validateToken(token)

  if (!isValid) {
    const error = formatError("Unauthorized")
    return NextResponse.json(error, { status: 401 })
  }

  const body = await request.json()
  const userId = body.id
  const result = await updateUser(userId, body.data)

  return NextResponse.json(result)
}`,
  },
  {
    label: "Data Processing",
    type: "single",
    code: `import { readFile } from "fs/promises"
import { parse } from "csv-parse"
import { transform } from "./transformer"
import { saveToDatabase } from "./storage"

const MAX_BATCH_SIZE = 100
const RETRY_COUNT = 3

function validateRow(row) {
  const hasName = row.name && row.name.length > 0
  const hasEmail = row.email && row.email.includes("@")
  return hasName && hasEmail
}

function cleanData(row) {
  const name = row.name.trim()
  const email = row.email.toLowerCase().trim()
  return { name, email, processed: true }
}

async function processBatch(batch) {
  const cleaned = batch.map(cleanData)
  const transformed = transform(cleaned)
  await saveToDatabase(transformed)
  return transformed.length
}

async function processFile(filePath) {
  const content = await readFile(filePath, "utf-8")
  const records = await parse(content)

  const validRecords = records.filter(validateRow)
  let totalProcessed = 0

  for (let i = 0; i < validRecords.length; i += MAX_BATCH_SIZE) {
    const batch = validRecords.slice(i, i + MAX_BATCH_SIZE)
    const count = await processBatch(batch)
    totalProcessed = totalProcessed + count
  }

  return totalProcessed
}

processFile("./data/users.csv")`,
  },
  {
    label: "State Machine",
    type: "single",
    code: `const IDLE = "idle"
const LOADING = "loading"
const SUCCESS = "success"
const ERROR = "error"

function createMachine(config) {
  let currentState = config.initial
  let context = config.context

  function transition(event) {
    const stateConfig = config.states[currentState]
    const handler = stateConfig.on[event.type]

    if (!handler) return currentState

    if (handler.guard && !handler.guard(context, event)) {
      return currentState
    }

    currentState = handler.target

    if (handler.action) {
      context = handler.action(context, event)
    }

    return currentState
  }

  function getState() {
    return currentState
  }

  function getContext() {
    return context
  }

  return { transition, getState, getContext }
}

const fetchMachine = createMachine({
  initial: IDLE,
  context: { data: null, error: null, retries: 0 },
  states: {
    idle: {
      on: {
        FETCH: { target: LOADING }
      }
    },
    loading: {
      on: {
        SUCCESS: { target: SUCCESS },
        ERROR: { target: ERROR }
      }
    }
  }
})

const state = fetchMachine.getState()
const ctx = fetchMachine.getContext()
fetchMachine.transition({ type: "FETCH" })`,
  },
  // --- Multi-file sample projects ---
  {
    label: "Java Classes (3 files)",
    type: "multi",
    files: [
      {
        id: "user-java",
        name: "User.java",
        code: `public class User {
  private String name
  private String email
  private int age

  function User(name, email, age) {
    this.name = name
    this.email = email
    this.age = age
  }

  function getName() {
    return this.name
  }

  function getEmail() {
    return this.email
  }

  function getAge() {
    return this.age
  }

  function setName(name) {
    this.name = name
  }

  function toString() {
    return this.name + " (" + this.email + ")"
  }
}`,
      },
      {
        id: "user-service-java",
        name: "UserService.java",
        code: `import User from "./User"

class UserService {
  const users = []

  function addUser(name, email, age) {
    const user = new User(name, email, age)
    users.push(user)
    return user
  }

  function findByEmail(email) {
    return users.find(u => u.getEmail() === email)
  }

  function findByName(name) {
    return users.filter(u => u.getName().includes(name))
  }

  function removeUser(email) {
    const index = users.findIndex(u => u.getEmail() === email)
    if (index >= 0) {
      users.splice(index, 1)
      return true
    }
    return false
  }

  function getAllUsers() {
    return users
  }

  function getUserCount() {
    return users.length
  }
}

export default UserService`,
      },
      {
        id: "main-java",
        name: "Main.java",
        code: `import UserService from "./UserService"
import User from "./User"

function main() {
  const service = new UserService()

  // Add some users
  const alice = service.addUser("Alice", "alice@mail.com", 28)
  const bob = service.addUser("Bob", "bob@mail.com", 32)
  service.addUser("Charlie", "charlie@mail.com", 25)

  // Find users
  const found = service.findByEmail("alice@mail.com")
  const nameResults = service.findByName("Bob")

  // Display info
  console.log(alice.getName())
  console.log(alice.toString())
  console.log(bob.getAge())

  // Remove a user
  service.removeUser("charlie@mail.com")
  const count = service.getUserCount()
  const allUsers = service.getAllUsers()

  console.log("Total users: " + count)
}

main()`,
      },
    ],
  },
  {
    label: "React Project (3 files)",
    type: "multi",
    files: [
      {
        id: "button-tsx",
        name: "Button.tsx",
        code: `import { useState } from "react"

export function Button({ children, onClick, variant, disabled }) {
  const [isPressed, setIsPressed] = useState(false)

  const handleMouseDown = () => {
    setIsPressed(true)
  }

  const handleMouseUp = () => {
    setIsPressed(false)
  }

  const handleClick = () => {
    if (!disabled) {
      onClick()
    }
  }

  const getClassName = () => {
    const base = "btn"
    const variantClass = variant === "primary" ? "btn-primary" : "btn-default"
    const pressedClass = isPressed ? "btn-pressed" : ""
    return base + " " + variantClass + " " + pressedClass
  }

  return (
    <button
      className={getClassName()}
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      disabled={disabled}
    >
      {children}
    </button>
  )
}

export function IconButton({ icon, label, onClick }) {
  return (
    <Button onClick={onClick} variant="primary">
      <span className="icon">{icon}</span>
      <span className="label">{label}</span>
    </Button>
  )
}`,
      },
      {
        id: "use-auth-ts",
        name: "hooks/useAuth.ts",
        code: `import { useState } from "react"

export function useAuth() {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)

  async function login(email, password) {
    setIsLoading(true)
    setError(null)

    const response = await fetch("/api/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    })

    const data = await response.json()

    if (data.success) {
      setUser(data.user)
    } else {
      setError(data.message)
    }

    setIsLoading(false)
    return data
  }

  async function logout() {
    setIsLoading(true)
    await fetch("/api/logout", { method: "POST" })
    setUser(null)
    setIsLoading(false)
  }

  function isAuthenticated() {
    return user !== null
  }

  return { user, isLoading, error, login, logout, isAuthenticated }
}`,
      },
      {
        id: "app-tsx",
        name: "App.tsx",
        code: `import { useState } from "react"
import { Button, IconButton } from "./Button"
import { useAuth } from "./hooks/useAuth"

function Navbar({ user, onLogout }) {
  return (
    <nav>
      <h1>My App</h1>
      <div>
        <span>{user.name}</span>
        <Button onClick={onLogout} variant="default">
          Logout
        </Button>
      </div>
    </nav>
  )
}

function LoginForm({ onLogin }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")

  const handleSubmit = () => {
    onLogin(email, password)
  }

  return (
    <div>
      <input value={email} onChange={e => setEmail(e.target.value)} />
      <input value={password} onChange={e => setPassword(e.target.value)} />
      <IconButton icon="login" label="Sign In" onClick={handleSubmit} />
    </div>
  )
}

export default function App() {
  const { user, isLoading, error, login, logout, isAuthenticated } = useAuth()

  const handleLogin = async (email, password) => {
    await login(email, password)
  }

  const handleLogout = async () => {
    await logout()
  }

  if (isLoading) {
    return <div>Loading...</div>
  }

  if (!isAuthenticated()) {
    return <LoginForm onLogin={handleLogin} />
  }

  return (
    <div>
      <Navbar user={user} onLogout={handleLogout} />
      <main>
        <h2>Welcome, {user.name}</h2>
        <Button onClick={handleLogout} variant="primary">
          Sign Out
        </Button>
        {error && <p>{error}</p>}
      </main>
    </div>
  )
}`,
      },
    ],
  },
  {
    label: "Express API (3 files)",
    type: "multi",
    files: [
      {
        id: "database-ts",
        name: "database.ts",
        code: `export class Database {
  const connection = null
  const isConnected = false

  async function connect(url) {
    connection = await createConnection(url)
    isConnected = true
    return connection
  }

  async function query(sql, params) {
    if (!isConnected) {
      throw new Error("Not connected to database")
    }
    const result = await connection.execute(sql, params)
    return result.rows
  }

  async function insert(table, data) {
    const keys = Object.keys(data)
    const values = Object.values(data)
    const sql = "INSERT INTO " + table + " (" + keys.join(", ") + ") VALUES (?)"
    return await query(sql, values)
  }

  async function findById(table, id) {
    const sql = "SELECT * FROM " + table + " WHERE id = ?"
    const rows = await query(sql, [id])
    return rows[0]
  }

  async function disconnect() {
    if (connection) {
      await connection.close()
      isConnected = false
    }
  }
}`,
      },
      {
        id: "auth-middleware-ts",
        name: "middleware/auth.ts",
        code: `import { Database } from "../database"

const db = new Database()
const SECRET_KEY = "my-secret-key"

export function hashPassword(password) {
  const hash = crypto.createHash("sha256")
  hash.update(password + SECRET_KEY)
  return hash.digest("hex")
}

export function verifyPassword(password, hashedPassword) {
  const hashed = hashPassword(password)
  return hashed === hashedPassword
}

export async function authenticate(token) {
  if (!token) return null

  const decoded = decodeToken(token)
  if (!decoded) return null

  const user = await db.findById("users", decoded.userId)
  return user
}

function decodeToken(token) {
  const parts = token.split(".")
  if (parts.length !== 3) return null
  const payload = JSON.parse(atob(parts[1]))
  return payload
}

export function generateToken(userId) {
  const header = btoa(JSON.stringify({ alg: "HS256" }))
  const payload = btoa(JSON.stringify({ userId, exp: Date.now() + 86400000 }))
  const signature = hashPassword(header + "." + payload)
  return header + "." + payload + "." + signature
}`,
      },
      {
        id: "routes-ts",
        name: "routes/users.ts",
        code: `import { Database } from "../database"
import { authenticate, hashPassword, generateToken, verifyPassword } from "../middleware/auth"

const db = new Database()

export async function registerUser(req) {
  const { name, email, password } = req.body

  const hashedPassword = hashPassword(password)

  await db.insert("users", {
    name,
    email,
    password: hashedPassword
  })

  const user = await db.findById("users", email)
  const token = generateToken(user.id)

  return { user, token }
}

export async function loginUser(req) {
  const { email, password } = req.body

  const user = await db.findById("users", email)

  if (!user) {
    throw new Error("User not found")
  }

  const isValid = verifyPassword(password, user.password)
  if (!isValid) {
    throw new Error("Invalid password")
  }

  const token = generateToken(user.id)
  return { user, token }
}

export async function getProfile(req) {
  const user = await authenticate(req.headers.authorization)

  if (!user) {
    throw new Error("Unauthorized")
  }

  return user
}

export async function updateProfile(req) {
  const user = await authenticate(req.headers.authorization)

  if (!user) {
    throw new Error("Unauthorized")
  }

  await db.query("UPDATE users SET name = ? WHERE id = ?", [req.body.name, user.id])
  const updatedUser = await db.findById("users", user.id)
  return updatedUser
}`,
      },
    ],
  },
];

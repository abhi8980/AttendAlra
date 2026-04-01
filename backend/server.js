const express = require("express")
const cors = require("cors")

const qrRoutes = require("./routes/qrRoutes")
const attendanceRoutes = require("./routes/attendanceRoutes")

const app = express()

app.use(cors())
app.use(express.json())

// routes
app.use("/api/qr", qrRoutes)
app.use("/api/attendance", attendanceRoutes)

// test route
app.get("/", (req,res)=>{
    res.send("Smart Attendance Backend Running 🚀")
})

const PORT = process.env.PORT || 5000

app.listen(PORT, ()=>{
    console.log(`Server running on port ${PORT}`)
})

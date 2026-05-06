require("dotenv").config();

const express = require("express");
const app = express();
const cors = require("cors");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const axios = require("axios");

const auth = require("./middleware/auth");
const Transaction = require("./models/Transaction");
const User = require("./models/User");

app.use(cors());
app.use(express.json());

/* ---------------- DB ---------------- */

mongoose.connect("mongodb://localhost:27017/ExpenseTracker")
  .then(() => console.log("DB connected"))
  .catch(err => console.log(err));

/* ---------------- AUTH ---------------- */

// REGISTER
app.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // validation
    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields required" });
    }

    const exists = await User.findOne({ email });
    if (exists) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(password, salt);

    const user = new User({ name, email, password: hashed });
    await user.save();

    res.json({ message: "User registered" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/admin/users", auth, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    const users = await User.find().select("-password");
    res.json(users);

  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

app.delete("/admin/user/:id", auth, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    await User.findByIdAndDelete(req.params.id);

    res.json({ message: "User deleted" });

  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

// LOGIN
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // validation
    if (!email || !password) {
      return res.status(400).json({ message: "All fields required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign(
  {
    id: user._id,
    email: user.email,
    role: user.role   // 🔥 MUST BE HERE
  },
  process.env.JWT_SECRET,
  { expiresIn: "1d" }
);

    res.json({ token });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ---------------- AI ---------------- */

app.post("/ai", auth, async (req, res) => {
  try {
    const text = req.body.text;

    const response = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "llama-3.1-8b-instant",
        messages: [
          {
            role: "user",
            content: `Give short financial advice (max 2 sentences): ${text}`
          }
        ],
        max_tokens: 50
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json"
        }
      }
    );

    const result = response.data.choices[0].message.content;
    res.json({ generated_text: result });

  } catch (err) {
    console.log("AI ERROR:", err.response?.data || err.message);
    res.status(500).json({ error: "AI error" });
  }
});

/* ---------------- TRANSACTIONS ---------------- */

// ADD
app.post("/add", auth, async (req, res) => {
  try {
    const { title, amount, category, type } = req.body;

    // 🔥 validation based on type
    if (!title || !amount || !type) {
      return res.status(400).json({ message: "Title, amount, and type required" });
    }

    if (type === "Expense" && !category) {
      return res.status(400).json({ message: "Category required for expense" });
    }

    const tx = new Transaction({
      ...req.body,
      userId: req.user.id,
      category: category || "Income" // fallback
    });

    await tx.save();
    res.json(tx);

  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

app.put("/update/:id", auth, async (req, res) => {
  try {
    const updated = await Transaction.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.user.id   // 🔐 security
      },
      req.body,
      { new: true }
    );

    res.json(updated);

  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

// GET ALL
app.get("/transactions", auth, async (req, res) => {
  try {
    const page = Number(req.query.page) || 1;
    const limit = 5; // items per page

    const total = await Transaction.countDocuments({
      userId: req.user.id
    });

    const data = await Transaction.find({ userId: req.user.id })
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({
      data,
      total,
      page,
      pages: Math.ceil(total / limit)
    });

  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/balance", auth, async (req, res) => {
  try {
    const transactions = await Transaction.find({ userId: req.user.id });

    const income = transactions
      .filter(t => t.type === "Income")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const expense = transactions
      .filter(t => t.type === "Expense")
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const balance = income - expense;

    res.json({
      income,
      expense,
      balance
    });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE (SECURE)
app.delete("/delete/:id", auth, async (req, res) => {
  try {
    await Transaction.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id
    });

    res.json({ message: "Deleted successfully" });

  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


// FILTER
app.get("/filter", auth, async (req, res) => {
  try {
    const { category, type, fromDate, toDate } = req.query;

    const page = Number(req.query.page) || 1;
    const limit = 5;

    let query = { userId: req.user.id };

    if (category) query.category = category;
    if (type) query.type = type;

    if (fromDate || toDate) {
      query.date = {};
      if (fromDate) query.date.$gte = new Date(fromDate);
      if (toDate) query.date.$lte = new Date(toDate);
    }

    const total = await Transaction.countDocuments(query);

    const data = await Transaction.find(query)
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({
      data,
      total,
      page,
      pages: Math.ceil(total / limit)
    });

  } catch {
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/export", auth, async (req, res) => {
  try {
    const { category, type, fromDate, toDate } = req.query;

    let query = { userId: req.user.id };

    if (category) query.category = category;
    if (type) query.type = type;

    if (fromDate || toDate) {
      query.date = {};
      if (fromDate) query.date.$gte = new Date(fromDate);
      if (toDate) query.date.$lte = new Date(toDate);
    }

    const data = await Transaction.find(query).sort({ date: -1 });

    let csv = "Title,Amount,Category,Type,Date\n";

    data.forEach(t => {
      csv += `${t.title},${t.amount},${t.category},${t.type},${new Date(t.date).toLocaleString()}\n`;
    });

    res.header("Content-Type", "text/csv");
    res.attachment("transactions.csv");
    res.send(csv);

  } catch {
    res.status(500).json({ message: "Export failed" });
  }
});

/* ---------------- ROOT ---------------- */

app.get("/", (req, res) => {
  res.send("API running");
});

/* ---------------- SERVER ---------------- */

app.listen(5000, () => console.log("Server running on port 5000"));
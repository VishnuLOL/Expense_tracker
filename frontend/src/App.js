import { useState, useEffect } from "react";
import axios from "axios";
import "./App.css";
import { Pie } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend, CategoryScale, PointElement } from "chart.js";
import { FaMoneyBillWave, FaRobot, FaSignOutAlt } from "react-icons/fa";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

ChartJS.register(CategoryScale, PointElement, ArcElement, Tooltip, Legend);

function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [loadingAI, setLoadingAI] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  // AUTH
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(!!localStorage.getItem("token"));
  const [isAdmin, setIsAdmin] = useState(false);

  // DATA
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState("Expense");
  const [expenses, setExpenses] = useState([]);
  const [aiInsight, setAiInsight] = useState("");
  const [editId, setEditId] = useState(null);

  const [filterCategory, setFilterCategory] = useState("");
const [filterType, setFilterType] = useState("");
const [fromDate, setFromDate] = useState("");
const [toDate, setToDate] = useState("");

  const [balanceData, setBalanceData] = useState({
  income: 0,
  expense: 0,
  balance: 0
});
const [users, setUsers] = useState([]);

const fetchUsers = async () => {
  const res = await axios.get("http://localhost:5000/admin/users", getConfig());
  setUsers(res.data);
};
  const getConfig = () => ({
    headers: {
      Authorization: `Bearer ${localStorage.getItem("token")}`
    }
  });

  // 🔐 REGISTER
  const register = async () => {
    try {
      await axios.post("http://localhost:5000/register", { name: email, email, password });
      toast.success("Registered! Login now");
      setIsRegister(false);
    } catch (err) {
      const msg = err.response?.data?.message || "Registration failed";
      toast.error(msg);
    }
  };

  // 🔐 LOGIN
  const login = async () => {
    if (!email || !password) {
      toast.error("Enter both email and password");
      return;
    }

    try {
      const res = await axios.post("http://localhost:5000/login", { email, password });

      localStorage.setItem("token", res.data.token);
      setIsLoggedIn(true);
      toast.success("Login successful");

    } catch (err) {
      const msg = err.response?.data?.message || "Login failed";
      toast.error(msg);
      setPassword("");
    }
  };

  // 🔓 LOGOUT
  const logout = () => {
    localStorage.removeItem("token");
    setIsLoggedIn(false);
  };

  const fetchBalance = async () => {
  try {
    const res = await axios.get("http://localhost:5000/balance", getConfig());
    setBalanceData(res.data);
  } catch {
    toast.error("Error fetching balance");
  }
};

  // 📥 FETCH
  const fetchExpenses = async () => {
  try {
    const url =
      filterCategory || filterType || fromDate || toDate
        ? "http://localhost:5000/filter"
        : "http://localhost:5000/transactions";

    const res = await axios.get(url, {
      ...getConfig(),
      params: {
        category: filterCategory,
        type: filterType,
        fromDate,
        toDate,
        page   // 🔥 send page
      }
    });

    setExpenses(res.data.data);
    setPages(res.data.pages);

  } catch {
    toast.error("Error fetching data");
  }
};

 useEffect(() => {
  const token = localStorage.getItem("token");

  if (token) {
    const decoded = JSON.parse(atob(token.split(".")[1]));
    setIsAdmin(decoded.role === "admin");
  }
}, [isLoggedIn]);
  useEffect(() => {
    if (isLoggedIn){
      fetchBalance();
      fetchExpenses();
    }

  }, [isLoggedIn, page, filterCategory, filterType, fromDate, toDate]);

  useEffect(() => {
    if (isLoggedIn && expenses.length > 0) getAIInsight();
  }, [expenses]);

  useEffect(() => {
    document.body.className = darkMode ? "dark" : "";
  }, [darkMode]);

useEffect(() => {
  const token = localStorage.getItem("token");

  if (token) {
    const decoded = JSON.parse(atob(token.split(".")[1]));
    console.log("DECODED TOKEN:", decoded); // 👈 IMPORTANT

    setIsAdmin(decoded.role === "admin");
  }
}, [isLoggedIn]);
  const applyFilters = () => {
  setPage(1);
  fetchExpenses();
};
  // ➕ ADD
  const addExpense = async () => {
  if (!title || !amount || !type) {
  toast.error("Fill all fields");
  return;
}

if (type === "Expense" && !category) {
  toast.error("Category required for expense");
  return;
}

  if (editId) {
    await axios.put(`http://localhost:5000/update/${editId}`, {
      title,
      amount,
      category: category || "Income",
      date
    }, getConfig());

    toast.success("Updated!");
    setEditId(null);

  } else {
    await axios.post("http://localhost:5000/add", {
      title,
      amount,
      category: category || "Income",
      type,
      date: date || new Date()
    }, getConfig());

    toast.success("Added!");
  }

  setTitle("");
  setAmount("");
  setCategory("");
  setDate("");

  fetchExpenses();
  fetchBalance();
};

  // ❌ DELETE
  const deleteExpense = async (id) => {
    await axios.delete(`http://localhost:5000/delete/${id}`, getConfig());
    toast.success("Deleted");
    fetchExpenses();
    fetchBalance();
  };

  // 🤖 AI
  const getAIInsight = async () => {
    setLoadingAI(true);
    try {
      const text = expenses.map(e => `${e.category} ${e.amount}`).join(", ");
      const res = await axios.post("http://localhost:5000/ai", { text }, getConfig());
      setAiInsight(res.data.generated_text);
    } catch {
      setAiInsight("Error generating insight");
    }
    setLoadingAI(false);
  };

  // 📊 CHART
  const categoryData = {};
  expenses.forEach(e => {
    categoryData[e.category] = (categoryData[e.category] || 0) + Number(e.amount);
  });

  const pieData = {
    labels: Object.keys(categoryData),
    datasets: [{
      data: Object.values(categoryData),
      backgroundColor: ["#7b2ff7", "#ff5252", "#ff9800", "#00bcd4", "#4caf50"]
    }]
  };

  const exportCSV = async () => {
  try {
    const res = await axios.get("http://localhost:5000/export", {
      ...getConfig(),
      responseType: "blob"
    });

    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "expenses.csv");
    document.body.appendChild(link);
    link.click();

  } catch {
    toast.error("Export failed");
  }
};

  const total = expenses.reduce((sum, e) => sum + Number(e.amount), 0);

  // 🔐 LOGIN PAGE
  if (!isLoggedIn) {
    return (
      <div className="auth-page">
        <ToastContainer />

        <div className="auth-card">
          <h1 className="auth-title">Expense Tracker</h1>
          <p className="auth-sub">Welcome back! Please login</p>

          <div className="auth-toggle">
            <button className={!isRegister ? "active" : ""} onClick={() => setIsRegister(false)}>Login</button>
            <button className={isRegister ? "active" : ""} onClick={() => setIsRegister(true)}>Register</button>
          </div>

          <div className="auth-form">
            <input className="auth-input" placeholder="Email" onChange={(e) => setEmail(e.target.value)} />
            <input className="auth-input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />

            <button className="auth-button" onClick={isRegister ? register : login}>
              {isRegister ? "Register" : "Login"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 🏠 MAIN APP
  return (
    
    <div className="container">
      <ToastContainer />

      <button onClick={() => setDarkMode(!darkMode)}>
        {darkMode ? "Light Mode" : "Dark Mode"}
      </button>

      <button onClick={logout}><FaSignOutAlt /> Logout</button>

      <h1 style={{ color: "#7b2ff7" }}>Expense Tracker</h1>

      <div className="top">
  <div className="card">
    <h3>Income</h3>
    <h2 style={{ color: "green" }}>₹{balanceData.income}</h2>
  </div>

  <div className="card">
    <h3>Expense</h3>
    <h2 style={{ color: "red" }}>₹{balanceData.expense}</h2>
  </div>

  <div className="card">
    <h3>Balance</h3>
    <h2 style={{ color: "#7b2ff7" }}>₹{balanceData.balance}</h2>
  </div>

        <div className="card">
          <h3><FaRobot /> AI Insight</h3>
          <p>{loadingAI ? "🤖 Thinking..." : aiInsight}</p>
        </div>
      </div>

      <div className="chart-box">
        <Pie data={pieData} />
      </div>

      <div className="form-box">
        <input className="input" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} style={{margin:'10px'}} />
        <input className="input" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />

        {type === "Expense" && (
  <select
    className="input"
    value={category}
    onChange={(e) => setCategory(e.target.value)} style={{marginLeft:'10px'}}
  >
    <option value="">Select Category</option>
    <option>Food</option>
    <option>Travel</option>
    <option>Shopping</option>
    <option>Bills</option>
    <option>Entertainment</option>
  </select>
)}
        <select className="input"  onChange={(e) => setType(e.target.value)}style={{margin:'10px'}} >
  <option value="Expense">Expense</option>
  <option value="Income">Income</option>
</select>
        <input  className="input"  type="date"  value={date}  onChange={(e) => setDate(e.target.value)} style={{margin:'10px'}} />        
        <button className="button" onClick={addExpense}>Add Expense</button>
      </div>

<div className="form-box">
<select className="input" onChange={(e) => setFilterCategory(e.target.value)} style={{margin:'10px'}} >
  <option value="">All Categories</option>
  <option>Food</option>
  <option>Travel</option>
  <option>Shopping</option>
  <option>Bills</option>
  <option>Entertainment</option>
</select>

<select className="input" onChange={(e) => setFilterType(e.target.value)}>
  <option value="">All</option>
  <option>Expense</option>
  <option>Income</option>
</select>

<input className="input" type="date" onChange={(e) => setFromDate(e.target.value)} style={{margin:'10px'}} />
<input className="input" type="date" onChange={(e) => setToDate(e.target.value)} />

<button className="button" onClick={fetchExpenses} style={{margin:'10px'}} >Apply Filters</button>
<button className="button" onClick={() => {
  setFilterCategory("");
  setFilterType("");
  setFromDate("");
  setToDate("");
  fetchExpenses();
}}>
  Reset
</button>
</div>

      <div className="list">
        <h2>Expenses</h2>
        <button onClick={exportCSV}>
  Export CSV
</button>

        {expenses.length === 0 ? (
          <p>No transactions yet 🚀</p>
        ) : (
          expenses.map(e => (
            <div className="card" key={e._id}>
              <span>{e.title}</span>
              <span>{e.category}</span>
              <span>₹{e.amount}</span>
              <span>{new Date(e.date).toLocaleDateString()}</span>
              <button onClick={() => {
  setTitle(e.title);
  setAmount(e.amount);
  setCategory(e.category);
  setDate(e.date?.slice(0,16));
  setEditId(e._id);
}}>
  ✏️
</button>
              <button onClick={() => deleteExpense(e._id)}>✕</button>
            </div>
          ))
        )}
      </div>
      <div className="pagination">
  <button
    disabled={page === 1}
    onClick={() => setPage(page - 1)}
  >
    Prev
  </button>

  <span>Page {page} of {pages}</span>

  <button
    disabled={page === pages}
    onClick={() => setPage(page + 1)}
  >
    Next
  </button>
</div>
{isAdmin && (
  <div className="card">
    <h2>Admin Panel</h2>

    <button onClick={fetchUsers}>Load Users</button>

    {users.map(u => (
      <div key={u._id}>
        <span>{u.email}</span>

        <button onClick={async () => {
          await axios.delete(
            `http://localhost:5000/admin/user/${u._id}`,
            getConfig()
          );
          fetchUsers();
        }}>
          Delete
        </button>
      </div>
    ))}
  </div>
)}
    </div>
  );
}

export default App;
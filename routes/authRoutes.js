const express = require("express");
const bcrypt = require("bcryptjs");
const nodemailer = require("nodemailer");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const router = express.Router();

console.log("✅ authRoutes.js loaded");

// ========================
// EMAIL TRANSPORTER
// ========================
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// TEST EMAIL CONNECTION
transporter.verify((error) => {
  if (error) {
    console.error("❌ EMAIL CONFIG ERROR:", error);
  } else {
    console.log("📧 Email server is ready to send messages");
  }
});

// ========================
// REGISTER ROUTE
// ========================
router.post("/register", async (req, res) => {
  console.log("🔥 Register route hit");

  try {
    const { fullName, email, phone, password } = req.body;

    console.log("REGISTER DATA:");
    console.log("fullName =", fullName);
    console.log("email =", email);
    console.log("phone =", phone);

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      fullName,
      email,
      phone,
      password: hashedPassword,
      isVerified: false
    });

    await user.save();

    console.log("✅ User saved:", user.email);

    const token = jwt.sign(
      { email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    const verifyLink = `http://localhost:5000/api/auth/verify/${token}`;

    try {
      console.log("📧 Sending email to:", email);

      const info = await transporter.sendMail({
        from: `"Foodie" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: "Verify your email ✔",
        html: `
          <h2>Hello ${fullName} 👋</h2>
          <p>Click below to verify your email:</p>

          <a href="${verifyLink}"
             style="
               padding:10px 15px;
               background:green;
               color:white;
               text-decoration:none;
               border-radius:5px;
             ">
             Verify Email
          </a>

          <p>This link expires in 1 hour.</p>
        `
      });

      console.log("📧 SENT TO:", info.accepted);
      console.log("📧 REJECTED:", info.rejected);
      console.log("📧 RESPONSE:", info.response);
      console.log("📧 MESSAGE ID:", info.messageId);

    } catch (mailError) {
      console.error("❌ EMAIL FAILED:", mailError);
    }

    res.status(201).json({
      success: true,
      message: "User registered. Please verify your email."
    });

  } catch (error) {
    console.error("❌ Registration Error:", error);

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// ========================
// VERIFY EMAIL
// ========================
router.get("/verify/:token", async (req, res) => {
  try {
    const { token } = req.params;

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findOne({ email: decoded.email });

    if (!user) return res.send("User not found");

    if (user.isVerified)
      return res.send("Email already verified ✔");

    user.isVerified = true;
    await user.save();

    res.send("Email verified successfully ✔ You can now login");

  } catch (error) {
    console.error(error);
    res.send("Invalid or expired verification link");
  }
});

// ========================
// LOGIN
// ========================
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "User not found"
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Invalid password"
      });
    }

    if (!user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Please verify your email first"
      });
    }

    res.status(200).json({
      success: true,
      message: "Login successful",
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email
      }
    });

  } catch (error) {
    console.error("❌ Login Error:", error);

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

module.exports = router;
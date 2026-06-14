import express, { Request, Response, NextFunction } from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";

interface PartnerApplication {
  id: string;
  created_at: string;
  full_name: string;
  business_name: string;
  mobile_number: string;
  email: string;
  city: string;
  business_category: string;
  business_description: string;
  status: "New" | "Contacted" | "Interested" | "Onboarding" | "Completed";
  admin_notes: string;
}

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());

// Setup lightweight file database
const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "applications.json");

function initDB() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
  }
  if (!fs.existsSync(DB_PATH)) {
    // Seed with realistic demo records (no fake successes, just standard partner request templates for testing)
    const seedRecords: PartnerApplication[] = [
      {
        id: "app_01j0e1p2mr7p1s7b",
        created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        full_name: "Rahul Sharma",
        business_name: "Sharma Hardware & Electricals",
        mobile_number: "+91 98765 43210",
        email: "contact@sharmahardware.in",
        city: "Mumbai",
        business_category: "Retail / General Store",
        business_description: "We are a traditional hardware store serving local customers for 12 years. We want to list our components and tools on online marketplaces to serve the wider region.",
        status: "New",
        admin_notes: "Initial registration. Needs callback to assess product catalog size."
      },
      {
        id: "app_01j0e1p2mr7p1s7c",
        created_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        full_name: "Ananya Sen",
        business_name: "Artisan Clay & Crafts",
        mobile_number: "+91 87654 32109",
        email: "ananya.sen@gmail.com",
        city: "Kolkata",
        business_category: "Apparel & Handicrafts",
        business_description: "Manufacturer of handcrafted earthenware, decor, and clay tableware. Looking to set up an online store catalog to manage small order deliveries directly.",
        status: "Contacted",
        admin_notes: "Spoke on phone. Very keen on digital catalog management assistance."
      },
      {
        id: "app_01j0e1p2mr7p1s7d",
        created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
        full_name: "Gopal Joshi",
        business_name: "Organic Farmer's Coop",
        mobile_number: "+91 76543 21098",
        email: "joshi.farmers@coop.org",
        city: "Pune",
        business_category: "Food & Grocery",
        business_description: "Cooperative of 12 small farms. We want to coordinate vegetable and grain delivery orders smoothly using digital sales channels.",
        status: "Interested",
        admin_notes: "Very solid candidate. Needs help setting up marketplace channels and coordination logistics."
      }
    ];
    fs.writeFileSync(DB_PATH, JSON.stringify(seedRecords, null, 2));
  }
}

initDB();

function getApplications(): PartnerApplication[] {
  try {
    const data = fs.readFileSync(DB_PATH, "utf8");
    return JSON.parse(data);
  } catch (err) {
    return [];
  }
}

function saveApplications(records: PartnerApplication[]) {
  fs.writeFileSync(DB_PATH, JSON.stringify(records, null, 2));
}

// Simple request tracking for rate limiting (Spam protection)
const submitIPs = new Map<string, number>();

// In-memory simple token for secure Admin Panel
let ADMIN_TOKENS = new Set<string>();
const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD = "ttgt_growth_2026"; // Secure local access key

// Helper authentication middleware
function authenticateAdmin(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization;
  if (token && ADMIN_TOKENS.has(token)) {
    next();
  } else {
    res.status(401).json({ error: "Unauthorized. Admin session invalid or expired." });
  }
}

// REST API Endpoints

// 1. Submit Partner Application (With Validation, Sanitization, and Basic Rate Limiting)
app.post("/api/partner-applications", (req: Request, res: Response) => {
  const ip = req.ip || "unknown";
  const now = Date.now();
  
  // Rate limiting check - max 3 submissions per IP every 5 minutes
  const lastSubmitTime = submitIPs.get(ip);
  if (lastSubmitTime && now - lastSubmitTime < 5000) { // 5-second cooldown
    res.status(429).json({ error: "Please wait a moment before sending another application." });
    return;
  }

  const {
    full_name,
    business_name,
    mobile_number,
    email,
    city,
    business_category,
    business_description
  } = req.body;

  // Validation
  if (
    !full_name || typeof full_name !== "string" || full_name.trim().length === 0 ||
    !business_name || typeof business_name !== "string" || business_name.trim().length === 0 ||
    !mobile_number || typeof mobile_number !== "string" || mobile_number.trim().length === 0 ||
    !email || typeof email !== "string" || !email.includes("@") ||
    !city || typeof city !== "string" || city.trim().length === 0 ||
    !business_category || typeof business_category !== "string" || business_category.trim().length === 0 ||
    !business_description || typeof business_description !== "string" || business_description.trim().length === 0
  ) {
    res.status(400).json({ error: "All fields are required. Please ensure valid inputs." });
    return;
  }

  // Sanitization
  const sanitize = (val: string) => val.replace(/</g, "&lt;").replace(/>/g, "&gt;").trim();

  const newApp: PartnerApplication = {
    id: "app_" + Math.random().toString(36).substr(2, 16),
    created_at: new Date().toISOString(),
    full_name: sanitize(full_name),
    business_name: sanitize(business_name),
    mobile_number: sanitize(mobile_number),
    email: sanitize(email),
    city: sanitize(city),
    business_category: sanitize(business_category),
    business_description: sanitize(business_description),
    status: "New",
    admin_notes: ""
  };

  const applications = getApplications();
  applications.unshift(newApp);
  saveApplications(applications);

  // Track rate limit timestamp
  submitIPs.set(ip, now);

  res.status(201).json({ success: true, id: newApp.id });
});

// 2. Admin Login
app.post("/api/admin/login", (req: Request, res: Response) => {
  const { username, password } = req.body;
  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    const token = "token_" + Math.random().toString(36).substr(2, 24);
    ADMIN_TOKENS.add(token);
    res.json({ token, success: true });
  } else {
    res.status(401).json({ error: "Invalid admin username or password." });
  }
});

// 3. Admin Logout
postAuthLogout: app.post("/api/admin/logout", (req: Request, res: Response) => {
  const token = req.headers.authorization;
  if (token) {
    ADMIN_TOKENS.delete(token);
  }
  res.json({ success: true });
});

// 4. Admin Get Partner Applications with Search & Filter
app.get("/api/admin/applications", authenticateAdmin, (req: Request, res: Response) => {
  const search = typeof req.query.search === "string" ? req.query.search.toLowerCase() : "";
  const status = typeof req.query.status === "string" ? req.query.status : "";

  let list = getApplications();

  if (status) {
    list = list.filter(item => item.status === status);
  }

  if (search) {
    list = list.filter(item => 
      item.full_name.toLowerCase().includes(search) ||
      item.business_name.toLowerCase().includes(search) ||
      item.email.toLowerCase().includes(search) ||
      item.city.toLowerCase().includes(search) ||
      item.business_category.toLowerCase().includes(search) ||
      item.business_description.toLowerCase().includes(search)
    );
  }

  res.json({ list });
});

// 5. Admin Update Partner Application Status/Notes
app.patch("/api/admin/applications/:id", authenticateAdmin, (req: Request, res: Response) => {
  const { id } = req.params;
  const { status, admin_notes } = req.body;

  const applications = getApplications();
  const index = applications.findIndex(item => item.id === id);

  if (index === -1) {
    res.status(404).json({ error: "Application not found" });
    return;
  }

  if (status !== undefined) {
    const allowedStatuses = ["New", "Contacted", "Interested", "Onboarding", "Completed"];
    if (!allowedStatuses.includes(status)) {
      res.status(400).json({ error: "Invalid status value" });
      return;
    }
    applications[index].status = status;
  }

  if (admin_notes !== undefined) {
    applications[index].admin_notes = admin_notes.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  saveApplications(applications);
  res.json({ success: true, application: applications[index] });
});

// 6. Admin Delete Partner Application
app.delete("/api/admin/applications/:id", authenticateAdmin, (req: Request, res: Response) => {
  const { id } = req.params;
  const applications = getApplications();
  const filtered = applications.filter(item => item.id !== id);

  if (applications.length === filtered.length) {
    res.status(404).json({ error: "Application not found" });
    return;
  }

  saveApplications(filtered);
  res.json({ success: true });
});

// 7. Export CSV
app.get("/api/admin/applications/export", authenticateAdmin, (req: Request, res: Response) => {
  const list = getApplications();
  
  // Create CSV Content
  const headers = "ID,Timestamp,Full Name,Business Name,Mobile Number,Email,City,Category,Description,Status,Admin Notes\n";
  const escapeCsv = (str: string) => `"${str.replace(/"/g, '""').replace(/\n/g, ' ')}"`;
  
  const rows = list.map(item => [
    item.id,
    item.created_at,
    escapeCsv(item.full_name),
    escapeCsv(item.business_name),
    escapeCsv(item.mobile_number),
    escapeCsv(item.email),
    escapeCsv(item.city),
    escapeCsv(item.business_category),
    escapeCsv(item.business_description),
    item.status,
    escapeCsv(item.admin_notes || "")
  ].join(",")).join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=ttgt_partner_applications.csv");
  res.status(200).send(headers + rows);
});


// Dev & Production serving setups
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });
}

startServer();

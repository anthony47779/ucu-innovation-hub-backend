const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config();

let pool;

const initialize = async () => {
  try {
    const dbName = process.env.DB_NAME || 'ucu_innovators_hub';
    
    // First, connect without database to create it if needed
    const tempConnection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || ''
    });

    // Create database if it doesn't exist
    await tempConnection.query(`CREATE DATABASE IF NOT EXISTS ${dbName}`);
    console.log(`Database '${dbName}' is ready`);
    await tempConnection.end();

    // Now create connection pool with database
    pool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: dbName,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });

    // Test connection
    const connection = await pool.getConnection();
    console.log('Database connected successfully');
    connection.release();

    // Create tables and seed data
    await createTables();
    await seedData();

    return pool;
  } catch (error) {
    console.error('Database connection error:', error);
    throw error;
  }
};

const createTables = async () => {
  const connection = await pool.getConnection();
  
  try {
    // Disable foreign key checks temporarily
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    
    // Drop existing tables if they exist (for clean setup)
    await connection.query('DROP TABLE IF EXISTS comments');
    await connection.query('DROP TABLE IF EXISTS project_team_members');
    await connection.query('DROP TABLE IF EXISTS projects');
    await connection.query('DROP TABLE IF EXISTS users');
    
    // Users table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        full_name VARCHAR(255) NOT NULL,
        role ENUM('student', 'supervisor', 'admin') DEFAULT 'student',
        faculty VARCHAR(255),
        department VARCHAR(255),
        student_id VARCHAR(50),
        reset_token VARCHAR(255),
        reset_token_expires DATETIME,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    // Projects table (without foreign keys first)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS projects (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(100) NOT NULL,
        technologies TEXT NOT NULL,
        github_link VARCHAR(500),
        live_demo_link VARCHAR(500),
        project_document VARCHAR(500),
        status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
        submitted_by INT NOT NULL,
        reviewed_by INT,
        review_comments TEXT,
        faculty VARCHAR(255),
        department VARCHAR(255),
        year INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    // Add foreign keys to projects table
    try {
      await connection.query(`
        ALTER TABLE projects
        ADD CONSTRAINT fk_projects_submitted_by
        FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE CASCADE
      `);
    } catch (e) {
      // Foreign key might already exist
    }
    
    try {
      await connection.query(`
        ALTER TABLE projects
        ADD CONSTRAINT fk_projects_reviewed_by
        FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
      `);
    } catch (e) {
      // Foreign key might already exist
    }

    // Project team members table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS project_team_members (
        id INT AUTO_INCREMENT PRIMARY KEY,
        project_id INT NOT NULL,
        user_id INT NOT NULL,
        role VARCHAR(100) DEFAULT 'member',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_team_member (project_id, user_id)
      )
    `);

    // Add foreign keys to project_team_members
    try {
      await connection.query(`
        ALTER TABLE project_team_members
        ADD CONSTRAINT fk_team_members_project
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      `);
    } catch (e) {
      // Foreign key might already exist
    }
    
    try {
      await connection.query(`
        ALTER TABLE project_team_members
        ADD CONSTRAINT fk_team_members_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      `);
    } catch (e) {
      // Foreign key might already exist
    }

    // Comments table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS comments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        project_id INT NOT NULL,
        user_id INT NOT NULL,
        comment TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Add foreign keys to comments
    try {
      await connection.query(`
        ALTER TABLE comments
        ADD CONSTRAINT fk_comments_project
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      `);
    } catch (e) {
      // Foreign key might already exist
    }
    
    try {
      await connection.query(`
        ALTER TABLE comments
        ADD CONSTRAINT fk_comments_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      `);
    } catch (e) {
      // Foreign key might already exist
    }

    // Re-enable foreign key checks
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');

    console.log('Tables created successfully');
  } catch (error) {
    // Re-enable foreign key checks even on error
    await connection.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    console.error('Error creating tables:', error);
    throw error;
  } finally {
    connection.release();
  }
};

const seedData = async () => {
  const connection = await pool.getConnection();
  
  try {
    // Check if users already exist
    const [users] = await connection.query('SELECT COUNT(*) as count FROM users');
    
    if (users[0].count > 0) {
      console.log('Database already seeded');
      return;
    }

    // Hash passwords
    const hashedPassword = await bcrypt.hash('password123', 10);
    const adminPassword = await bcrypt.hash('admin123', 10);
    const supervisorPassword = await bcrypt.hash('supervisor123', 10);

    // Insert sample users
    await connection.query(`
      INSERT INTO users (email, password, full_name, role, faculty, department, student_id) VALUES
      ('student@ucu.ac.ug', ?, 'John Doe', 'student', 'Faculty of Science and Technology', 'Computer Science', 'STU001'),
      ('jane.smith@ucu.ac.ug', ?, 'Jane Smith', 'student', 'Faculty of Science and Technology', 'Information Technology', 'STU002'),
      ('supervisor@ucu.ac.ug', ?, 'Dr. Sarah Johnson', 'supervisor', 'Faculty of Science and Technology', 'Computer Science', NULL),
      ('admin@ucu.ac.ug', ?, 'Admin User', 'admin', NULL, NULL, NULL)
    `, [hashedPassword, hashedPassword, supervisorPassword, adminPassword]);

    // Get inserted user IDs
    const [insertedUsers] = await connection.query('SELECT id, role FROM users ORDER BY id');
    const student1Id = insertedUsers[0].id;
    const student2Id = insertedUsers[1].id;
    const supervisorId = insertedUsers[2].id;

    // Insert sample projects
    await connection.query(`
      INSERT INTO projects (title, description, category, technologies, github_link, live_demo_link, status, submitted_by, faculty, department, year) VALUES
      ('E-Learning Platform', 'An interactive e-learning platform for online courses with video streaming and quizzes', 'Web Application', 'React, Node.js, MySQL, Express', 'https://github.com/example/elearning', 'https://elearning-demo.com', 'approved', ?, 'Faculty of Science and Technology', 'Computer Science', 2024),
      ('Mobile Health App', 'A mobile application for tracking patient health records and appointments', 'Mobile Application', 'React Native, Firebase, MongoDB', 'https://github.com/example/healthapp', 'https://healthapp-demo.com', 'pending', ?, 'Faculty of Science and Technology', 'Information Technology', 2024),
      ('AI Chatbot System', 'An intelligent chatbot system for customer service automation', 'AI/ML', 'Python, TensorFlow, Flask, PostgreSQL', 'https://github.com/example/chatbot', NULL, 'approved', ?, 'Faculty of Science and Technology', 'Computer Science', 2024)
    `, [student1Id, student2Id, student1Id]);

    // Update one project as reviewed
    await connection.query(`
      UPDATE projects SET reviewed_by = ?, review_comments = 'Excellent project! Well documented and innovative.' WHERE id = 1
    `, [supervisorId]);

    // Add team members
    await connection.query(`
      INSERT INTO project_team_members (project_id, user_id, role) VALUES
      (1, ?, 'Lead Developer'),
      (2, ?, 'Project Manager'),
      (3, ?, 'AI Engineer')
    `, [student1Id, student2Id, student1Id]);

    console.log('Sample data seeded successfully');
  } catch (error) {
    console.error('Error seeding data:', error);
  } finally {
    connection.release();
  }
};

const getPool = () => pool;

module.exports = {
  initialize,
  getPool
};


const express = require('express');
const db = require('../config/database');

const router = express.Router();

// FAQ data
const faqs = [
  {
    question: "How do I submit a project?",
    answer: "To submit a project, log in as a student, go to 'Submit Project', fill in all required details including title, description, category, technologies used, GitHub link (if available), and upload your project documentation. Once submitted, your project will be reviewed by a supervisor."
  },
  {
    question: "What information do I need to submit a project?",
    answer: "You need to provide: project title, description, category, technologies used, GitHub repository link (optional), live demo link (optional), project documentation (PDF), faculty, department, and year."
  },
  {
    question: "How long does project approval take?",
    answer: "Project approval typically takes 3-5 business days. Supervisors review submissions and may approve, reject, or request modifications. You'll be notified of the status via email."
  },
  {
    question: "Can I update my project after submission?",
    answer: "Yes, you can update your project after submission. However, if your project is already approved, updates will require re-approval from a supervisor."
  },
  {
    question: "What happens if my project is rejected?",
    answer: "If your project is rejected, you'll receive feedback from the supervisor explaining the reasons. You can address the concerns and resubmit your project for review."
  },
  {
    question: "Who can view my project?",
    answer: "Once approved, your project becomes visible in the public gallery where anyone can view it. Pending projects are only visible to you and supervisors/admins."
  },
  {
    question: "How do I reset my password?",
    answer: "Click on 'Forgot Password' on the login page, enter your email address, and you'll receive a password reset link. Click the link and follow the instructions to set a new password."
  },
  {
    question: "Can I collaborate with other students on a project?",
    answer: "Yes! You can add team members to your project. When submitting, you can add other students as team members, and they'll be credited on the project page."
  },
  {
    question: "What categories of projects are accepted?",
    answer: "We accept various categories including Web Applications, Mobile Applications, AI/ML projects, Desktop Applications, IoT projects, and other innovative technology solutions."
  },
  {
    question: "How do I search for projects?",
    answer: "You can search for projects using the search bar or filter by faculty, department, category, technology, or year. The public gallery displays all approved projects."
  }
];

// Simple AI-like chatbot using keyword matching
router.post('/chat', async (req, res) => {
  try {
    const { message } = req.body;
    
    if (!message) {
      return res.status(400).json({ message: 'Message is required' });
    }

    const lowerMessage = message.toLowerCase();

    // Check for exact FAQ matches
    let response = null;
    for (const faq of faqs) {
      const questionWords = faq.question.toLowerCase().split(' ');
      const messageWords = lowerMessage.split(' ');
      
      // Check if message contains key words from FAQ
      const matchCount = questionWords.filter(word => 
        messageWords.some(msgWord => msgWord.includes(word) || word.includes(msgWord))
      ).length;

      if (matchCount >= 2 || lowerMessage.includes(faq.question.toLowerCase().substring(0, 10))) {
        response = faq.answer;
        break;
      }
    }

    // Keyword-based responses
    if (!response) {
      if (lowerMessage.includes('password') || lowerMessage.includes('forgot') || lowerMessage.includes('reset')) {
        response = faqs.find(f => f.question.includes('password')).answer;
      } else if (lowerMessage.includes('submit') || lowerMessage.includes('upload') || lowerMessage.includes('project')) {
        response = faqs.find(f => f.question.includes('submit')).answer;
      } else if (lowerMessage.includes('approval') || lowerMessage.includes('review') || lowerMessage.includes('status')) {
        response = faqs.find(f => f.question.includes('approval')).answer;
      } else if (lowerMessage.includes('update') || lowerMessage.includes('edit') || lowerMessage.includes('modify')) {
        response = faqs.find(f => f.question.includes('update')).answer;
      } else if (lowerMessage.includes('reject') || lowerMessage.includes('rejected')) {
        response = faqs.find(f => f.question.includes('rejected')).answer;
      } else if (lowerMessage.includes('view') || lowerMessage.includes('visible') || lowerMessage.includes('public')) {
        response = faqs.find(f => f.question.includes('view')).answer;
      } else if (lowerMessage.includes('collaborate') || lowerMessage.includes('team') || lowerMessage.includes('member')) {
        response = faqs.find(f => f.question.includes('collaborate')).answer;
      } else if (lowerMessage.includes('category') || lowerMessage.includes('type')) {
        response = faqs.find(f => f.question.includes('categories')).answer;
      } else if (lowerMessage.includes('search') || lowerMessage.includes('find')) {
        response = faqs.find(f => f.question.includes('search')).answer;
      } else {
        response = "I'm here to help! You can ask me about submitting projects, password reset, project approval, collaboration, or any other questions about the UCU Innovators Hub. Try asking: 'How do I submit a project?' or 'How do I reset my password?'";
      }
    }

    res.json({ response });
  } catch (error) {
    console.error('Chatbot error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get FAQs
router.get('/faqs', (req, res) => {
  res.json(faqs);
});

module.exports = router;


import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import multer from 'multer';
import cors from 'cors';
import axios from 'axios';
import mammoth from 'mammoth';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Quality metrics calculations
function calculateATSScore(resumeText, skills, experience) {
  let score = 60;
  const hasStandardSections = /experience|work|education|skills/i.test(resumeText);
  if (hasStandardSections) score += 10;
  const commonKeywords = ['leadership', 'management', 'strategic', 'analytical', 'communication', 'team', 'project', 'developed', 'implemented'];
  const foundKeywords = commonKeywords.filter(k => resumeText.toLowerCase().includes(k));
  score += (foundKeywords.length / commonKeywords.length) * 15;
  const highDemandSkills = ['javascript', 'python', 'react', 'node', 'sql', 'aws', 'docker', 'kubernetes', 'typescript', 'java'];
  const foundSkills = skills.filter(s => highDemandSkills.some(hs => s.toLowerCase().includes(hs)));
  score += (foundSkills.length / highDemandSkills.length) * 10;
  if (experience.length >= 3) score += 5;
  if (experience.length >= 5) score += 5;
  return Math.min(100, Math.round(score));
}

function calculateReadabilityScore(text) {
  const words = text.split(/\s+/).length;
  const sentences = text.split(/[.!?]+/).length;
  const syllables = text.toLowerCase().replace(/[^a-z]/g, '').length;
  if (sentences === 0) return 50;
  const avgWordsPerSentence = words / sentences;
  const avgSyllablesPerWord = syllables / words;
  let score = 206.835 - (1.015 * avgWordsPerSentence) - (84.6 * avgSyllablesPerWord);
  score = Math.min(100, Math.max(0, score));
  return Math.round(score);
}

function calculateFormatScore(resumeText) {
  let score = 70;
  if (/(•|\*|\-)\s/.test(resumeText)) score += 10;
  if (/\d{4}\s*[-–]\s*\d{4}|present|current/i.test(resumeText)) score += 10;
  if (/(experience|work|education|skills|projects)/i.test(resumeText)) score += 10;
  return Math.min(100, score);
}

function calculateKeywordScore(resumeText, targetRole) {
  const roleKeywords = {
    'developer': ['javascript', 'react', 'node', 'python', 'java', 'api', 'database', 'git'],
    'manager': ['leadership', 'team', 'strategy', 'planning', 'budget', 'mentoring', 'goals'],
    'designer': ['ui', 'ux', 'figma', 'adobe', 'prototype', 'wireframe', 'user research'],
    'analyst': ['data', 'sql', 'excel', 'tableau', 'statistics', 'analytics', 'reporting']
  };
  const keywords = roleKeywords[targetRole?.toLowerCase()] || roleKeywords.developer;
  const foundKeywords = keywords.filter(k => resumeText.toLowerCase().includes(k));
  return Math.round((foundKeywords.length / keywords.length) * 100);
}

// Job search functions - global, no location limits
async function searchJobsSerpAPI(skills) {
  try {
    const apiKey = process.env.SERPAPI_KEY;
    if (!apiKey) {
      console.log('SerpAPI key not found');
      return null;
    }
    
    const searchTerm = skills.slice(0, 5).join(' ');
    console.log(`Searching SerpAPI for: ${searchTerm}`);
    
    const url = `https://serpapi.com/search.json?engine=google_jobs&q=${encodeURIComponent(searchTerm)}&api_key=${apiKey}`;
    const response = await axios.get(url, { timeout: 10000 });
    
    if (response.data && response.data.jobs_results && response.data.jobs_results.length > 0) {
      console.log(`SerpAPI found ${response.data.jobs_results.length} jobs`);
      
      return response.data.jobs_results.slice(0, 10).map(job => {
        let exactUrl = null;
        
        if (job.share_link) {
          exactUrl = job.share_link;
        }
        else if (job.apply_options && job.apply_options.length > 0) {
          const applyOption = job.apply_options.find(opt => opt.link);
          if (applyOption) exactUrl = applyOption.link;
        }
        else if (job.job_provider_url) {
          exactUrl = job.job_provider_url;
        }
        else if (job.job_id) {
          exactUrl = `https://www.google.com/search?q=${encodeURIComponent(job.title + ' ' + job.company_name + ' job')}&ibp=htl;jobs&htidocid=${job.job_id}`;
        }
        
        return {
          title: job.title,
          company: job.company_name,
          location: job.location || 'Remote / Global',
          description: job.description || '',
          salary: job.detected_extensions?.salary || 'Not specified',
          url: exactUrl,
          source: 'Google Jobs',
          posted: job.detected_extensions?.posted_at || 'Recently',
          jobType: job.detected_extensions?.schedule_type || 'Full-time',
          jobId: job.job_id,
          via: job.via || 'Google Jobs'
        };
      });
    }
    return [];
  } catch (error) {
    console.error('SerpAPI error:', error.message);
    return null;
  }
}

// Backup job search if main API fails
async function searchJobsAdzuna(skills) {
  try {
    const appId = process.env.ADZUNA_APP_ID;
    const apiKey = process.env.ADZUNA_API_KEY;
    
    if (!appId || !apiKey) {
      console.log('Adzuna keys not found');
      return null;
    }
    
    const searchTerm = skills.slice(0, 5).join(' ');
    const url = `https://api.adzuna.com/v1/api/jobs/us/search/1?app_id=${appId}&app_key=${apiKey}&what=${encodeURIComponent(searchTerm)}&results_per_page=5`;
    
    const response = await axios.get(url, { timeout: 10000 });
    
    if (response.data && response.data.results) {
      console.log(`Adzuna found ${response.data.results.length} jobs`);
      return response.data.results.map(job => ({
        title: job.title,
        company: job.company.display_name,
        location: job.location.display_name || 'Various Locations',
        description: job.description?.substring(0, 200) || '',
        salary: job.salary_min && job.salary_max ? `$${job.salary_min/1000}k - $${job.salary_max/1000}k` : 'Not specified',
        url: job.redirect_url,
        source: 'Adzuna',
        posted: job.created,
        via: job.company.display_name
      }));
    }
    return [];
  } catch (error) {
    console.error('Adzuna error:', error.message);
    return null;
  }
}

// Last resort - AI generated job suggestions
async function getAIMatchedJobs(skills, experience, currentRole) {
  const prompt = `Suggest 5 job matches for this candidate (anywhere in the world).
  
Skills: ${skills.join(', ')}
Experience: ${experience} years
Role: ${currentRole || 'Professional'}

Return JSON:
{
  "matches": [
    {
      "title": "Job Title",
      "company": "Company Name",
      "location": "Remote/Global",
      "description": "Brief description",
      "salary": "Salary range",
      "matchScore": 0-100,
      "matchReason": "Why this fits",
      "missingSkills": ["skill1", "skill2"],
      "growthPotential": "High/Medium/Low",
      "url": null,
      "source": "AI Generated"
    }
  ]
}`;

  const response = await axios.post(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      model: 'google/gemini-2.0-flash-001',
      messages: [
        {
          role: 'system',
          content: 'You are a job matching algorithm. Output only valid JSON. No markdown.'
        },
        { role: 'user', content: prompt }
      ]
    },
    {
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    }
  );

  let content = response.data?.choices?.[0]?.message?.content || '';
  content = content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  const result = JSON.parse(content);
  
  result.matches = result.matches.map(job => ({
    ...job,
    url: `https://www.google.com/search?q=${encodeURIComponent(job.title + ' ' + job.company + ' job')}&ibp=htl;jobs`
  }));
  
  return result;
}

// PDF parser loading
let pdfParse = null;
try {
  const pdfModule = await import('pdf-parse');
  pdfParse = pdfModule.default || pdfModule;
  console.log('PDF parser ready');
} catch (err1) {
  console.log('First PDF method failed:', err1.message);
  try {
    const { createRequire } = await import('module');
    const require = createRequire(import.meta.url);
    pdfParse = require('pdf-parse');
    console.log('PDF parser loaded via require');
  } catch (err2) {
    console.error('PDF parser failed:', err2.message);
    pdfParse = null;
  }
}

async function extractPdfText(buffer) {
  if (pdfParse && typeof pdfParse === 'function') {
    try {
      const data = await pdfParse(buffer);
      return data.text;
    } catch (err) {
      console.error('PDF parse error:', err);
      throw err;
    }
  }
  const bufferString = buffer.toString('utf-8', 0, 1000);
  if (bufferString.includes('%PDF')) {
    throw new Error('PDF may be scanned. Please use a text-based PDF or try DOCX/TXT format.');
  }
  throw new Error('Unable to parse PDF. Please use DOCX or TXT format.');
}

// Clean up AI response structure
function validateAndSanitizeAnalysis(analysis) {
  const defaultStructure = {
    candidateInfo: {
      name: "Not specified",
      email: "Not specified",
      phone: "Not specified",
      location: "Not specified"
    },
    extractedData: {
      skills: [],
      education: [],
      experience: []
    },
    evaluation: {
      score: 65,
      qualityAnalysis: "Resume analysis completed",
      strengths: ["Document uploaded successfully"],
      weaknesses: ["Limited content for analysis"]
    },
    suggestions: [
      "Add quantifiable achievements",
      "Include relevant certifications",
      "Tailor skills to target jobs"
    ],
    jobMatching: {
      topCategories: ["General Professional"],
      suitableRoles: ["Professional Candidate"]
    },
    careerGrowth: {
      missingSkills: [],
      recommendedCertifications: []
    },
    detailedMetrics: {
      atsScore: 70,
      readabilityScore: 65,
      formatScore: 75,
      keywordScore: 68
    }
  };

  const sanitized = { ...defaultStructure, ...analysis };
  sanitized.candidateInfo = { ...defaultStructure.candidateInfo, ...sanitized.candidateInfo };
  sanitized.extractedData = { ...defaultStructure.extractedData, ...sanitized.extractedData };
  sanitized.evaluation = { ...defaultStructure.evaluation, ...sanitized.evaluation };
  sanitized.jobMatching = { ...defaultStructure.jobMatching, ...sanitized.jobMatching };
  sanitized.careerGrowth = { ...defaultStructure.careerGrowth, ...sanitized.careerGrowth };
  sanitized.detailedMetrics = { ...defaultStructure.detailedMetrics, ...sanitized.detailedMetrics };
  
  sanitized.extractedData.skills = sanitized.extractedData.skills || [];
  sanitized.extractedData.education = sanitized.extractedData.education || [];
  sanitized.extractedData.experience = sanitized.extractedData.experience || [];
  sanitized.evaluation.strengths = sanitized.evaluation.strengths || [];
  sanitized.evaluation.weaknesses = sanitized.evaluation.weaknesses || [];
  sanitized.suggestions = sanitized.suggestions || [];
  sanitized.jobMatching.topCategories = sanitized.jobMatching.topCategories || [];
  sanitized.jobMatching.suitableRoles = sanitized.jobMatching.suitableRoles || [];
  sanitized.careerGrowth.missingSkills = sanitized.careerGrowth.missingSkills || [];
  sanitized.careerGrowth.recommendedCertifications = sanitized.careerGrowth.recommendedCertifications || [];
  
  return sanitized;
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 5000;

  app.use(cors());
  app.use(express.json());

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const allowedTypes = [
        'application/pdf',
        'text/plain',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ];
      if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported file type. Please upload PDF, DOCX, or TXT.'));
      }
    },
  });

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ 
      status: 'healthy', 
      timestamp: new Date().toISOString(), 
      pdfParser: !!pdfParse,
      features: ['Quality Metrics', 'Job Matching'],
      jobApi: {
        serpapi: !!process.env.SERPAPI_KEY,
        adzuna: !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_API_KEY)
      }
    });
  });

  // Test upload endpoint
  app.post('/api/test-upload', upload.single('resume'), (req, res) => {
    res.json({
      message: 'Upload successful',
      fileName: req.file?.originalname,
      fileType: req.file?.mimetype,
      fileSize: req.file?.size,
      pdfParserAvailable: !!pdfParse
    });
  });

  // Job matching endpoint - global search
  app.post('/api/match-jobs', async (req, res) => {
    try {
      const { skills, experience, currentRole } = req.body;
      
      console.log('\nJob matching request');
      console.log(`Skills: ${skills.slice(0, 5).join(', ')}`);
      console.log(`Experience: ${experience} years`);
      console.log('Searching jobs globally');
      
      let jobs = [];
      let sourceUsed = '';
      
      // Try SerpAPI first
      console.log('Trying SerpAPI...');
      let serpJobs = await searchJobsSerpAPI(skills);
      
      if (serpJobs && serpJobs.length > 0) {
        jobs = serpJobs;
        sourceUsed = 'Google Jobs';
        console.log(`Found ${jobs.length} jobs via SerpAPI`);
      } else {
        console.log('SerpAPI failed, trying Adzuna...');
        let adzunaJobs = await searchJobsAdzuna(skills);
        
        if (adzunaJobs && adzunaJobs.length > 0) {
          jobs = adzunaJobs;
          sourceUsed = 'Adzuna';
          console.log(`Found ${jobs.length} jobs via Adzuna`);
        } else {
          console.log('Using AI generated matches...');
          const aiMatches = await getAIMatchedJobs(skills, experience, currentRole);
          jobs = aiMatches.matches || [];
          sourceUsed = 'AI Generated';
          console.log(`Generated ${jobs.length} AI job matches`);
        }
      }
      
      // Calculate match scores
      const enhancedJobs = jobs.map(job => {
        const matchedSkills = skills.filter(skill => 
          job.title?.toLowerCase().includes(skill.toLowerCase()) ||
          job.description?.toLowerCase().includes(skill.toLowerCase())
        );
        
        let experienceScore = 0;
        if (experience >= 5) experienceScore = 30;
        else if (experience >= 3) experienceScore = 20;
        else if (experience >= 1) experienceScore = 10;
        
        const skillMatchPercentage = (matchedSkills.length / Math.max(skills.length, 1)) * 60;
        const matchScore = Math.min(100, Math.round(skillMatchPercentage + experienceScore + 10));
        
        return {
          ...job,
          matchScore,
          matchedSkillsCount: matchedSkills.length,
          matchReason: matchedSkills.length > 0 
            ? `Matches ${matchedSkills.length} of your ${skills.length} key skills`
            : 'Based on your profile',
          missingSkills: skills.filter(s => 
            !job.title?.toLowerCase().includes(s.toLowerCase()) &&
            !job.description?.toLowerCase().includes(s.toLowerCase())
          ).slice(0, 4),
          growthPotential: matchScore >= 80 ? 'High' : matchScore >= 60 ? 'Medium' : 'Low',
          hasValidUrl: job.url && job.url !== '#'
        };
      });
      
      enhancedJobs.sort((a, b) => b.matchScore - a.matchScore);
      
      const jobsWithUrls = enhancedJobs.filter(j => j.hasValidUrl).length;
      console.log(`Top match score: ${enhancedJobs[0]?.matchScore || 0}%`);
      console.log(`Jobs with direct links: ${jobsWithUrls}/${enhancedJobs.length}`);
      console.log('Job matching completed\n');
      
      res.json({
        matches: enhancedJobs.slice(0, 8),
        totalFound: enhancedJobs.length,
        jobsWithDirectLinks: jobsWithUrls,
        source: sourceUsed,
        searchType: 'Global Search',
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      console.error('Job matching error:', error);
      
      try {
        console.log('Using emergency AI fallback...');
        const { skills, experience, currentRole } = req.body;
        const aiMatches = await getAIMatchedJobs(skills, experience, currentRole);
        res.json({
          matches: aiMatches.matches || [],
          totalFound: aiMatches.matches?.length || 0,
          jobsWithDirectLinks: 0,
          source: 'AI Generated',
          searchType: 'Global',
          timestamp: new Date().toISOString()
        });
      } catch (fallbackError) {
        console.error('All job matching failed:', fallbackError);
        res.status(500).json({ 
          error: 'Job matching temporarily unavailable',
          matches: []
        });
      }
    }
  });

  // Main resume analysis endpoint
  app.post('/api/analyze-resume', upload.single('resume'), async (req, res) => {
    try {
      console.log('Resume analysis started');

      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      console.log(`File: ${req.file.originalname} (${req.file.mimetype}, ${req.file.size} bytes)`);

      let resumeText = '';

      try {
        if (req.file.mimetype === 'application/pdf') {
          console.log('Parsing PDF...');
          if (!pdfParse) {
            return res.status(400).json({ 
              error: 'PDF parser not available. Please use DOCX or TXT format.'
            });
          }
          const data = await extractPdfText(req.file.buffer);
          resumeText = data;
          console.log(`PDF extracted: ${resumeText.length} chars`);
          
          if (resumeText.length < 100) {
            return res.status(400).json({ 
              error: 'This PDF appears to be scanned. Please use a text-based PDF.'
            });
          }
        } 
        else if (req.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
          console.log('Parsing DOCX...');
          const result = await mammoth.extractRawText({ buffer: req.file.buffer });
          resumeText = result.value;
          console.log(`DOCX extracted: ${resumeText.length} chars`);
        } 
        else if (req.file.mimetype === 'text/plain') {
          console.log('Parsing TXT...');
          resumeText = req.file.buffer.toString('utf-8');
          console.log(`TXT extracted: ${resumeText.length} chars`);
        } 
        else {
          return res.status(400).json({ error: 'Unsupported file type' });
        }
      } catch (parseError) {
        console.error('Parse failed:', parseError);
        return res.status(400).json({ 
          error: `Text extraction failed: ${parseError.message}`
        });
      }

      if (!resumeText || resumeText.trim().length < 20) {
        return res.status(400).json({ 
          error: 'Not enough readable text in document'
        });
      }

      const maxLength = 15000;
      if (resumeText.length > maxLength) {
        resumeText = resumeText.substring(0, maxLength);
        console.log(`Text truncated to ${maxLength} chars`);
      }

      const prompt = `Analyze this resume and return ONLY valid JSON:

{
  "candidateInfo": {
    "name": "Full name",
    "email": "Email if found",
    "phone": "Phone if found",
    "location": "Location if found"
  },
  "extractedData": {
    "skills": ["skill1", "skill2"],
    "education": [{"degree": "Degree", "institution": "School", "year": "Year"}],
    "experience": [{"role": "Title", "company": "Company", "duration": "Dates", "description": "Duties"}]
  },
  "evaluation": {
    "score": 0-100,
    "qualityAnalysis": "Brief analysis",
    "strengths": ["strength1"],
    "weaknesses": ["weakness1"]
  },
  "suggestions": ["suggestion1", "suggestion2"],
  "jobMatching": {
    "topCategories": ["Category1"],
    "suitableRoles": ["Role1"]
  },
  "careerGrowth": {
    "missingSkills": ["skill1"],
    "recommendedCertifications": ["cert1"]
  }
}

Resume:
${resumeText}`;

      const openRouterKey = process.env.OPENROUTER_API_KEY;
      if (!openRouterKey) {
        return res.status(500).json({ error: 'API key missing' });
      }

      try {
        console.log('Calling AI service...');
        
        const response = await axios.post(
          'https://openrouter.ai/api/v1/chat/completions',
          {
            model: 'google/gemini-2.0-flash-001',
            messages: [
              {
                role: 'system',
                content: 'You are an HR analyst. Output only valid JSON. No markdown.'
              },
              { role: 'user', content: prompt }
            ]
          },
          {
            headers: {
              'Authorization': `Bearer ${openRouterKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 60000
          }
        );

        let content = response.data?.choices?.[0]?.message?.content || '';
        content = content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();

        let analysis;
        try {
          analysis = JSON.parse(content);
          console.log('AI response parsed');
          
          analysis.detailedMetrics = {
            atsScore: calculateATSScore(resumeText, analysis.extractedData?.skills || [], analysis.extractedData?.experience || []),
            readabilityScore: calculateReadabilityScore(resumeText),
            formatScore: calculateFormatScore(resumeText),
            keywordScore: calculateKeywordScore(resumeText, analysis.jobMatching?.topCategories?.[0])
          };
          console.log('Quality metrics added');
          
        } catch (jsonError) {
          console.error('JSON parse failed:', jsonError.message);
          return res.status(500).json({ error: 'AI returned invalid JSON' });
        }

        const validatedAnalysis = validateAndSanitizeAnalysis(analysis);
        console.log('Analysis complete');
        
        return res.json(validatedAnalysis);

      } catch (apiError) {
        console.error('AI service error:', apiError.message);
        return res.status(500).json({ error: 'AI analysis failed' });
      }
    } catch (error) {
      console.error('Server error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Frontend setup
  if (process.env.NODE_ENV !== 'production') {
    console.log('Setting up Vite...');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
      root: path.join(process.cwd(), 'vite-project')
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'vite-project', 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`
Server running at http://localhost:${PORT}
Frontend at http://localhost:5173

Features ready:
- Quality Metrics Dashboard
- Global Job Matching

Job API: ${process.env.SERPAPI_KEY ? 'SerpAPI configured' : 'SerpAPI not configured'}
PDF Parser: ${pdfParse ? 'Ready' : 'Not available'}
    `);
  });
}

startServer().catch(error => {
  console.error('Failed to start:', error);
  process.exit(1);
});
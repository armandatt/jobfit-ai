/** Shared technology lexicon (lowercase). Used for grounding checks and to keep PII rules from touching tech terms. */
export const TECH_TERMS: readonly string[] = [
  "javascript", "typescript", "python", "java", "c++", "c#", "kotlin", "swift", "rust", "golang", "ruby", "php",
  "scala", "dart", "matlab", "html", "css", "sass", "tailwind", "bootstrap", "react", "react native", "next.js",
  "nextjs", "angular", "vue", "svelte", "redux", "node.js", "nodejs", "express.js", "expressjs", "nestjs",
  "django", "flask", "fastapi", "spring", "spring boot", ".net", "asp.net", "laravel", "rails", "flutter",
  "graphql", "rest", "grpc", "websocket", "websockets", "sql", "mysql", "postgresql", "postgres", "sqlite",
  "mongodb", "redis", "firebase", "supabase", "dynamodb", "cassandra", "elasticsearch", "kafka", "rabbitmq",
  "docker", "kubernetes", "k8s", "terraform", "ansible", "jenkins", "github actions", "gitlab ci", "ci/cd",
  "aws", "azure", "gcp", "google cloud", "heroku", "vercel", "netlify", "linux", "git", "jest", "mocha",
  "cypress", "playwright", "selenium", "pytest", "junit", "tensorflow", "pytorch", "keras", "scikit-learn",
  "sklearn", "pandas", "numpy", "opencv", "hadoop", "spark", "tableau", "power bi", "figma", "llm", "openai",
  "gemini", "langchain", "nlp", "machine learning", "deep learning", "microservices", "oauth", "jwt",
];

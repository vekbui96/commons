/**
 * The curated dictionary the extractor recognises: common tech and business
 * skills, tools and certifications, each with its aliases.
 *
 * To extend it, add an entry: `label` is how it is shown and is also matched
 * (case-insensitive) unless it is listed in `exact`. `aliases` are matched
 * case-insensitively too; `exact` terms keep their case, for short or everyday
 * words that would otherwise match ordinary prose ("Go", "React", "Excel").
 * A test checks that ids are unique and that no term belongs to two entries.
 */

export type Category =
  | "language"
  | "frontend"
  | "backend"
  | "data"
  | "cloud"
  | "devops"
  | "testing"
  | "security"
  | "design"
  | "tool"
  | "business"
  | "practice"
  | "soft"
  | "certification";

export const CATEGORY_LABELS: Record<Category, string> = {
  language: "Languages",
  frontend: "Front end",
  backend: "Back end and APIs",
  data: "Data and analytics",
  cloud: "Cloud",
  devops: "DevOps and infrastructure",
  testing: "Testing and quality",
  security: "Security",
  design: "Design and UX",
  tool: "Tools",
  business: "Business and product",
  practice: "Ways of working",
  soft: "People skills",
  certification: "Certifications",
};

export interface Entry {
  id: string;
  label: string;
  category: Category;
  aliases?: string[];
  /** Case-sensitive terms. If the label is here, it is not also matched loosely. */
  exact?: string[];
}

type Row = [id: string, label: string, aliases?: string[], exact?: string[]];

function group(category: Category, rows: Row[]): Entry[] {
  return rows.map(([id, label, aliases, exact]) => ({ id, label, category, aliases, exact }));
}

export const SKILLS: Entry[] = [
  ...group("language", [
    ["javascript", "JavaScript", ["JS", "ES6", "ECMAScript"]],
    ["typescript", "TypeScript"],
    ["python", "Python"],
    ["java", "Java"],
    ["kotlin", "Kotlin"],
    ["csharp", "C#", ["C Sharp"]],
    ["cpp", "C++"],
    ["go", "Go", ["Golang"], ["Go"]],
    ["rust", "Rust"],
    ["ruby", "Ruby"],
    ["php", "PHP"],
    ["scala", "Scala"],
    ["swift", "Swift", [], ["Swift"]],
    ["sql", "SQL", ["T-SQL", "PL/SQL"]],
    ["bash", "Bash", ["shell scripting"]],
    ["powershell", "PowerShell"],
    ["html", "HTML", ["HTML5"]],
    ["css", "CSS", ["CSS3"]],
  ]),
  ...group("frontend", [
    ["react", "React", ["React.js", "ReactJS"], ["React"]],
    ["vue", "Vue", ["Vue.js", "VueJS"]],
    ["angular", "Angular", ["AngularJS"]],
    ["svelte", "Svelte", ["SvelteKit"]],
    ["nextjs", "Next.js", ["NextJS"]],
    ["redux", "Redux"],
    ["sass", "Sass", ["SCSS"]],
    ["tailwind", "Tailwind CSS", ["Tailwind"]],
    ["webpack", "Webpack"],
    ["vite", "Vite", [], ["Vite"]],
    ["responsive", "Responsive design", ["responsive web design", "responsive layouts"]],
    ["accessibility", "Accessibility", ["a11y", "WCAG"]],
    ["react-native", "React Native"],
  ]),
  ...group("backend", [
    ["nodejs", "Node.js", ["NodeJS"], ["Node"]],
    ["express", "Express", ["Express.js"], ["Express"]],
    ["django", "Django"],
    ["flask", "Flask"],
    ["fastapi", "FastAPI"],
    ["spring", "Spring Boot", ["Spring Framework"]],
    ["dotnet", ".NET", ["ASP.NET", ".NET Core", "dotnet"]],
    ["rails", "Ruby on Rails", ["Rails"]],
    ["rest", "REST APIs", ["REST API", "RESTful", "RESTful APIs"], ["REST"]],
    ["graphql", "GraphQL"],
    ["grpc", "gRPC"],
    ["microservices", "Microservices", ["microservice architecture"]],
    ["kafka", "Kafka", ["Apache Kafka"]],
    ["rabbitmq", "RabbitMQ"],
  ]),
  ...group("data", [
    ["postgresql", "PostgreSQL", ["Postgres"]],
    ["mysql", "MySQL"],
    ["mongodb", "MongoDB", ["Mongo"]],
    ["redis", "Redis"],
    ["dynamodb", "DynamoDB"],
    ["elasticsearch", "Elasticsearch", ["Elastic Search", "OpenSearch"]],
    ["nosql", "NoSQL"],
    ["snowflake", "Snowflake", [], ["Snowflake"]],
    ["bigquery", "BigQuery"],
    ["spark", "Apache Spark", ["PySpark"], ["Spark"]],
    ["airflow", "Airflow", ["Apache Airflow"]],
    ["dbt", "dbt", [], ["dbt"]],
    ["etl", "ETL", ["ELT", "data pipelines", "data pipeline"]],
    ["pandas", "pandas"],
    ["numpy", "NumPy"],
    ["ml", "Machine learning", ["ML"]],
    ["pytorch", "PyTorch"],
    ["tensorflow", "TensorFlow"],
    ["sklearn", "scikit-learn", ["sklearn"]],
    ["statistics", "Statistics", ["statistical analysis"]],
    ["ab-testing", "A/B testing", ["AB testing", "experimentation"]],
    ["data-analysis", "Data analysis", ["data analytics"]],
    ["data-viz", "Data visualization", ["data visualisation", "dashboards"]],
    ["tableau", "Tableau"],
    ["powerbi", "Power BI", ["PowerBI"]],
    ["looker", "Looker"],
    ["excel", "Excel", ["Microsoft Excel", "spreadsheets"], ["Excel"]],
  ]),
  ...group("cloud", [
    ["aws", "AWS", ["Amazon Web Services"]],
    ["azure", "Azure", ["Microsoft Azure"]],
    ["gcp", "GCP", ["Google Cloud", "Google Cloud Platform"]],
    ["lambda", "AWS Lambda", ["Lambda"]],
    ["serverless", "Serverless"],
    ["s3", "S3", [], ["S3"]],
    ["ec2", "EC2"],
    ["eks", "EKS"],
  ]),
  ...group("devops", [
    ["docker", "Docker", ["containers", "containerization"]],
    ["kubernetes", "Kubernetes", ["k8s"]],
    ["terraform", "Terraform"],
    ["iac", "Infrastructure as code", ["IaC"]],
    ["ansible", "Ansible"],
    ["helm", "Helm", [], ["Helm"]],
    ["cicd", "CI/CD", ["continuous integration", "continuous delivery", "continuous deployment"]],
    ["jenkins", "Jenkins"],
    ["github-actions", "GitHub Actions"],
    ["gitlab-ci", "GitLab CI"],
    ["linux", "Linux"],
    ["prometheus", "Prometheus"],
    ["grafana", "Grafana"],
    ["datadog", "Datadog"],
    ["observability", "Observability", ["monitoring"]],
    ["sre", "Site reliability engineering", ["SRE"]],
    ["nginx", "Nginx"],
  ]),
  ...group("testing", [
    ["unit-testing", "Unit testing", ["unit tests"]],
    ["test-automation", "Test automation", ["automated testing"]],
    ["tdd", "TDD", ["test-driven development"]],
    ["jest", "Jest"],
    ["vitest", "Vitest"],
    ["cypress", "Cypress"],
    ["playwright", "Playwright"],
    ["selenium", "Selenium"],
    ["pytest", "pytest"],
    ["junit", "JUnit"],
  ]),
  ...group("security", [
    ["oauth", "OAuth", ["OAuth2", "OpenID Connect", "OIDC"]],
    ["owasp", "OWASP"],
    ["iam", "IAM", ["identity and access management"]],
    ["encryption", "Encryption"],
    ["soc2", "SOC 2", ["SOC2"]],
  ]),
  ...group("design", [
    ["figma", "Figma"],
    ["sketch", "Sketch", [], ["Sketch"]],
    ["ux", "UX design", ["user experience", "UX"]],
    ["ui-design", "UI design", ["user interface design"]],
    ["user-research", "User research", ["usability testing"]],
    ["design-systems", "Design systems", ["design system"]],
    ["prototyping", "Prototyping"],
  ]),
  ...group("tool", [
    ["git", "Git", [], ["Git"]],
    ["github", "GitHub"],
    ["gitlab", "GitLab"],
    ["jira", "Jira"],
    ["confluence", "Confluence"],
    ["salesforce", "Salesforce"],
    ["hubspot", "HubSpot"],
    ["sap", "SAP", [], ["SAP"]],
    ["google-analytics", "Google Analytics", ["GA4"]],
    ["notion", "Notion", [], ["Notion"]],
  ]),
  ...group("business", [
    ["product-management", "Product management", ["product manager"]],
    ["roadmaps", "Roadmapping", ["product roadmap", "roadmaps", "roadmap"]],
    ["project-management", "Project management"],
    ["stakeholder", "Stakeholder management", ["stakeholder communication"]],
    ["budgeting", "Budgeting", ["budget management"]],
    ["forecasting", "Forecasting"],
    ["financial-modeling", "Financial modeling", ["financial modelling"]],
    ["crm", "CRM", ["customer relationship management"]],
    ["seo", "SEO", ["search engine optimization"]],
    ["kpis", "KPIs", ["KPI", "OKRs", "OKR"]],
    ["requirements", "Requirements gathering", ["business requirements"]],
    ["customer-success", "Customer success"],
  ]),
  ...group("practice", [
    ["agile", "Agile"],
    ["scrum", "Scrum"],
    ["kanban", "Kanban"],
    ["code-review", "Code review", ["code reviews"]],
    ["system-design", "System design", ["systems design", "distributed systems"]],
    ["incident", "Incident response", ["on-call", "incident management"]],
    ["documentation", "Technical writing", ["documentation"]],
  ]),
  ...group("soft", [
    ["communication", "Communication", ["communicator"]],
    ["leadership", "Leadership"],
    ["mentoring", "Mentoring", ["mentored", "mentor", "mentorship", "coaching"]],
    ["collaboration", "Cross-functional collaboration", ["cross-functional", "collaboration"]],
    ["problem-solving", "Problem solving", ["problem-solving"]],
  ]),
];

export const CERTIFICATIONS: Entry[] = group("certification", [
  ["aws-saa", "AWS Certified Solutions Architect", ["AWS Solutions Architect"]],
  ["aws-dev", "AWS Certified Developer"],
  ["aws-ccp", "AWS Certified Cloud Practitioner"],
  ["az-900", "Azure Fundamentals", ["AZ-900"]],
  ["az-104", "Azure Administrator", ["AZ-104"]],
  ["gcp-pro", "Google Cloud Professional", ["Professional Cloud Architect"]],
  ["cka", "CKA", ["Certified Kubernetes Administrator"]],
  ["ckad", "CKAD", ["Certified Kubernetes Application Developer"]],
  ["pmp", "PMP", ["Project Management Professional"]],
  ["csm", "Certified ScrumMaster", ["CSM", "Certified Scrum Master"]],
  ["psm", "Professional Scrum Master", ["PSM"]],
  ["cissp", "CISSP"],
  ["security-plus", "CompTIA Security+", ["Security+"]],
  ["comptia-a", "CompTIA A+"],
  ["network-plus", "CompTIA Network+", ["Network+"]],
  ["oscp", "OSCP"],
  ["itil", "ITIL"],
  ["six-sigma", "Six Sigma", ["Lean Six Sigma"]],
  ["cpa", "CPA", ["Certified Public Accountant"]],
  ["cfa", "CFA", ["Chartered Financial Analyst"]],
  ["salesforce-admin", "Salesforce Certified Administrator", ["Salesforce Administrator"]],
]);

export const DICTIONARY: Entry[] = [...SKILLS, ...CERTIFICATIONS];

/** Every term an entry is matched by, split by case rule. */
export function termsOf(entry: Entry): { loose: string[]; exact: string[] } {
  const exact = entry.exact ?? [];
  const loose = [entry.label, ...(entry.aliases ?? [])].filter((term) => !exact.includes(term));
  return { loose, exact };
}

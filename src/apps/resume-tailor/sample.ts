/**
 * The fictional example behind "Try an example" (and the tests). The person,
 * companies and school are made up, and the contact details use reserved
 * example values. Keep it generic: no real people, employers or schools, and
 * nothing from a real resume. `parts.test.ts` checks it.
 */

export const SAMPLE_RESUME = `Jordan Avery
Software Engineer
jordan.avery@example.com | (555) 010-0142 | Portland, OR

SUMMARY
Software engineer with 6 years of experience building web applications and APIs in JavaScript, TypeScript and Python.

EXPERIENCE
Software Engineer, Northwind Labs
Mar 2021 – Present
- Built REST APIs in Node.js and PostgreSQL serving 2 million requests a day.
- Moved the team's services to Docker and set up CI/CD with GitHub Actions.
- Mentored two junior engineers and led weekly code reviews.

Junior Developer, Bluefin Studio
06/2018 – 02/2021
- Built React front ends in TypeScript with accessible, responsive layouts.
- Wrote unit tests with Jest, raising coverage from 40% to 85%.

PROJECTS
- Trailhead: a hiking-trip planner in React and Python with a Flask API.

SKILLS
JavaScript, TypeScript, Python, React, Node.js, PostgreSQL, Docker, Git, Jest

EDUCATION
B.S. in Computer Science, Cascade State University, 2018`;

export const SAMPLE_POSTING = `Senior Platform Engineer
Harbor and Pine (Remote)

About the role
We're looking for a Senior Platform Engineer to build and run the developer platform our product teams ship on. You will own our Kubernetes clusters, infrastructure as code and the developer platform roadmap.

Requirements
- 5+ years of experience in software or platform engineering
- Strong experience with Kubernetes and Docker in production
- Infrastructure as code with Terraform
- Experience with AWS (EKS, RDS, S3)
- Proficiency in Go or Python
- CI/CD pipelines and developer platform tooling
- Bachelor's degree in Computer Science or equivalent experience

Nice to have
- Prometheus and Grafana for observability
- AWS Certified Solutions Architect
- PostgreSQL performance tuning
- Experience mentoring engineers

What you'll do
- Run and improve our Kubernetes platform and developer platform
- Write infrastructure as code for every environment
- Partner with product teams on reliability and observability`;

/** The same fictional person in the resume template format (tests and the PDF). */
export const SAMPLE_TEMPLATE = `---
name: Jordan Avery
headline: Software Engineer | Web Platforms & APIs
location: Portland, OR
email: jordan.avery@example.com
phone: (555) 010-0142
links:
  - example.com/jordan-avery
---

## Summary

Software engineer with 6 years of experience building web applications and APIs in JavaScript, TypeScript and Python.

## Technical Skills

- **Languages:** JavaScript, TypeScript, Python, SQL
- **Frameworks & Libraries:** React, Node.js, Flask
- **Cloud & DevOps:** Docker, GitHub Actions, CI/CD
- **Testing:** Jest, Unit Testing

## Professional Experience

### Northwind Labs | Software Engineer
_Mar 2021 – Present_

#### Platform & APIs

- Built REST APIs in Node.js and PostgreSQL serving 2 million requests a day.
- Moved the team's services to Docker and set up CI/CD with GitHub Actions.

#### Team

- Mentored two junior engineers and led weekly code reviews.

### Bluefin Studio | Junior Developer
_Jun 2018 – Feb 2021_

- Built React front ends in TypeScript with accessible, responsive layouts.
- Wrote unit tests with Jest, raising coverage from 40% to 85%.

## Projects

### Trailhead

- A hiking-trip planner in React and Python with a Flask API.

## Education

### Cascade State University | B.S. in Computer Science
_2018_

## Licenses & Certifications

- Example Cloud Practitioner
`;

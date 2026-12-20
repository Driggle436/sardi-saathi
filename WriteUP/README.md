Sardi Saathi is built for families caring for elderly relatives during cold weather—especially households that find it difficult to track shifting conditions or coordinate quickly.

**How It Helps**

By pairing regular multilingual check-ins with each member's preferences, clothing needs, and daily routine, the app turns environmental and family updates into actionable care:

Personalized winter-safety plans and hourly guidance tailored to each person.
Clear household alerts with visible Acknowledge and Escalate actions so relatives can coordinate a timely response.
Practical reassurance for elderly relatives—helping families spot risk earlier without adding medical complexity or replacing professional care.

**How AWS Powers It**

A serverless AWS architecture keeps the experience responsive and scalable behind a clean Next.js dashboard:

- AWS API Gateway exposes the household, check-in, dashboard, and alert APIs.
- AWS Lambda runs the care, coordination, and notification workflows.
- Amazon DynamoDB stores household profiles, preferences, plans, audit logs, and alerts.
- Amazon SNS publishes alerts so critical updates reach the right family members.
- Amazon Bedrock (Nova Lite) generates contextual, safety-focused guidance from live check-in and environmental data.

**Future Direction**

In a future update, Sardi Saathi could optionally integrate with wrist-worn devices for elders and children—using consent-based passive wellness and activity signals to surface changes even sooner.

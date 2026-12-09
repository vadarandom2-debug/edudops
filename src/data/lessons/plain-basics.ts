import type { Article } from "@/data/curriculum";

// Plain-English lessons. One running example: Rocket Pizza, a small pizza-delivery company
// with a website and an app. Maya is their DevOps engineer, Leo is a developer.

export const DEVOPS_PLAIN: Article = {
  id: "devops-plain-english",
  slug: "devops-plain-english",
  title: "What Is DevOps, Really?",
  description: "No jargon. One pizza shop. What DevOps actually is, explained so anyone can follow.",
  week: 1,
  readTime: 7,
  xp: 50,
  tags: ["devops", "beginner", "plain-english"],
  content: `# What Is DevOps, Really?

Forget the buzzwords for a minute. Let's talk about pizza.

**Rocket Pizza** is a small company. Customers order on a website and a phone app, and a driver brings the pizza. Behind the website there is software, and that software has to be written, tested, put online and kept running. DevOps is simply **the way a team does all of that quickly without breaking things**.

## The Pizza Shop Story

Picture two groups working at Rocket Pizza:

- **The kitchen** invents new recipes. In software, these are the **developers**. They write new features.
- **The front of house** gets pizzas to customers and keeps the ovens running. In software, this is **operations**. They run the servers.

In the old days, these two groups barely talked. The kitchen would invent a new pizza, hand it over on a Friday night and go home. If the oven caught fire, operations blamed the kitchen and the kitchen blamed the oven.

DevOps says: **one team owns the pizza from the recipe to the customer's door.** If it burns, everyone helps fix it, and everyone learns why.

[[diagram:silos-vs-devops]]

## A Real Example: Adding "Track My Order"

Rocket Pizza wants a new feature: customers can see where their driver is on a map. Here's how it goes the old way and the DevOps way.

| Step | The old way | The DevOps way |
|------|-------------|----------------|
| Building it | Six weeks of work, one huge change | Small pieces, merged every day |
| Testing | A tester clicks around for a week | Robots run 400 tests in 8 minutes on every change |
| Going live | A Friday-night release, everyone nervous | Turned on for 5% of customers first |
| Something breaks | The site is down for 3 hours | The undo button rolls back in 2 minutes |
| Afterwards | Blame and a long email | A short write-up: what broke and how to prevent it |

Same feature. The DevOps way is faster **and** safer, because each change is small and checked automatically.

[[diagram:plain-ship-flow]]

## The Five Words You'll Hear Every Day

| Word | What it really means | At Rocket Pizza |
|------|---------------------|-----------------|
| Pipeline | A conveyor belt that checks and ships code automatically | Every recipe change is taste-tested by a robot before it reaches a customer |
| Deploy | Putting new code onto the live website | Putting the new pizza on the menu |
| Rollback | Going back to the last version that worked | Taking the bad pizza off the menu, fast |
| Monitoring | Dashboards and alarms that watch the system | A screen showing orders per minute, with an alarm if they drop |
| Infrastructure as Code | Describing servers in a text file instead of clicking buttons | A written recipe for building a whole new kitchen, exactly the same every time |

## What a DevOps Engineer Actually Does

At Rocket Pizza, Maya is the DevOps engineer. Her job is to make it **easy and safe** for developers to ship. In a normal week she:

- Builds and fixes the pipeline that tests every change
- Sets up the servers (in the cloud) using code
- Watches the dashboards and gets called if the site goes down
- Makes sure passwords and customer data are kept safe
- Helps developers when their change won't deploy

She doesn't do everything herself. She builds the **roads** so everyone else can drive safely.

## Why Should You Care?

- Every company with an app or website needs this, from banks to pizza shops.
- AI now writes a lot of code, but someone still has to test it, ship it and keep it running.
- The skills (Linux, Git, pipelines, containers, cloud) are the same everywhere, so they travel with you.

## Try It Yourself

Pick an app you use every day, like a food delivery or taxi app. Ask yourself:

1. How often do you think they change it? (Hint: big apps ship many times a day.)
2. What would happen if it went down for an hour on a Friday night?
3. How would you test a change before millions of people see it?

If you can answer those, you already think like a DevOps engineer.

## Key Takeaways

- DevOps means **one team owns software from the idea to the customer**.
- Small changes, automatic checks and a quick undo button make shipping **fast and safe**.
- A DevOps engineer builds the roads; developers drive on them.

**Next up**: the official definition, the history and the "Three Ways" in [What is DevOps?](/learn/what-is-devops)`,
};

export const DAY_IN_LIFE: Article = {
  id: "devops-day-in-life",
  slug: "devops-day-in-life",
  title: "A Day in the Life of a DevOps Engineer",
  description: "Follow Maya through one real working day at Rocket Pizza, from stand-up to a production alert.",
  week: 2,
  readTime: 9,
  xp: 50,
  tags: ["devops", "career", "plain-english"],
  content: `# A Day in the Life of a DevOps Engineer

What does a DevOps engineer actually *do* all day? Let's follow **Maya** at Rocket Pizza through a normal Tuesday. Every task below is something real DevOps engineers do every week.

[[diagram:plain-maya-day]]

## 09:00 · Stand-up meeting

The team meets for 15 minutes. Each person says what they did yesterday, what they'll do today and what's blocking them.

Leo, a developer, says: "My change has been stuck in the pipeline since yesterday." Maya writes that down. Helping people ship is her main job.

## 09:30 · Reviewing a change to the servers

Another developer wants a new database for the loyalty-points feature. At Rocket Pizza, servers are described in code (Terraform), so the change arrives as a pull request, like any other code.

\`\`\`hcl
resource "aws_db_instance" "loyalty" {
  engine              = "postgres"
  instance_class      = "db.t4g.micro"
  allocated_storage   = 20
  publicly_accessible = false
  backup_retention_period = 7
}
\`\`\`

Maya checks a few things:

- **Is it private?** \`publicly_accessible = false\` means the internet can't reach it. Good.
- **Are there backups?** 7 days of backups. Good.
- **Is it the right size?** A small instance is fine to start; they can grow it later.

She approves it. The pipeline runs \`terraform plan\` to show exactly what will change before anything is created.

## 11:00 · Fixing Leo's stuck pipeline

Leo's change fails a test that has nothing to do with his work. Maya opens the pipeline log:

\`\`\`
Error: Cannot find module 'date-fns/format'
\`\`\`

A library the app uses released a new version overnight, and the app grabbed it automatically. The fix is to **pin** the version, which means telling the app "use exactly this version, not whatever is newest".

\`\`\`bash
npm install date-fns@3.6.0 --save-exact
git commit -am "Pin date-fns to stop surprise upgrades"
\`\`\`

The pipeline goes green and Leo's change ships. **Lesson:** builds should give the same result every time.

## 13:00 · Lunch and learning

Maya spends 30 minutes reading about a new Kubernetes feature. Tools change constantly; good engineers keep learning a little every week.

## 14:00 · Building a "golden path"

Every time a team starts a new service, they spend two days copying pipelines and dashboards. Maya builds a **template**: one command creates a new service that already has tests, a pipeline, monitoring and security scans.

This is called **platform engineering**: building tools so other teams don't have to solve the same problems again.

## 15:30 · An alert goes off

Maya's phone buzzes:

\`\`\`
ALERT: checkout is slow. 95% of payments now take over 4 seconds (normal: 1 second)
\`\`\`

She follows a calm routine:

1. **Look at the dashboard.** Slowness started at 15:12.
2. **Ask what changed.** A new version of the checkout service was deployed at 15:10.
3. **Undo it first, investigate second.**

\`\`\`bash
kubectl rollout undo deployment/checkout
kubectl rollout status deployment/checkout
\`\`\`

By 15:36, checkout is back to 1 second. Customers barely noticed. Later the team finds the cause: the new code asked the database for the whole order history on every payment.

## 16:30 · Writing a blameless postmortem

Maya writes a short report. "Blameless" means it focuses on **what in the system allowed this**, not on who made the mistake.

- **What happened:** checkout was slow for 24 minutes.
- **Why:** a slow database query wasn't caught by tests.
- **What we'll change:** add a speed test to the pipeline so slow queries fail before they ship.

## 17:30 · A quick cost check

The cloud bill shows a test server that's been running for three months, unused, costing about $300 a month. Maya checks that nobody needs it, then deletes it. Small habits like this save companies a lot of money.

## Skills Maya Used Today

| Time | Task | Skill |
|------|------|-------|
| 09:30 | Reviewed a database change | Terraform, cloud, security |
| 11:00 | Fixed a broken build | CI/CD, reading logs |
| 14:00 | Built a service template | Automation, platform thinking |
| 15:30 | Handled an incident | Monitoring, Kubernetes, staying calm |
| 16:30 | Wrote a postmortem | Communication |
| 17:30 | Cut cloud costs | Cloud, ownership |

## Is This Job for You?

You'll probably enjoy DevOps if you:

- Like solving puzzles, especially "why is this broken?"
- Enjoy automating boring, repeated tasks
- Like seeing the whole picture, not just one piece
- Can stay calm when something breaks

## Key Takeaways

- A DevOps engineer's day mixes **building** (pipelines, templates), **fixing** (broken builds, incidents) and **improving** (postmortems, costs).
- The most valuable habit in an incident: **undo first, investigate second**.
- Most of the job is helping other people ship safely.

Want to practise these moves? Try the [Linux lab](/labs/linux), then the [interview question bank](/interview).`,
};

export const NETWORK_PLAIN: Article = {
  id: "networking-plain-english",
  slug: "networking-plain-english",
  title: "How a Pizza Order Travels the Internet",
  description: "DNS, IP addresses, ports, HTTPS and load balancers, explained by following one real order.",
  week: 4,
  readTime: 10,
  xp: 75,
  tags: ["networking", "linux", "plain-english"],
  content: `# How a Pizza Order Travels the Internet

You tap **Order** in the Rocket Pizza app. Less than a second later, the kitchen sees your order. Let's follow that order step by step. Each step is something DevOps engineers set up, and something that can break.

[[diagram:plain-net-journey]]

## Step 1 · DNS: the internet's phone book

Your phone knows the name \`api.rocketpizza.com\`, but computers talk using numbers called **IP addresses**. DNS turns the name into a number, like looking up a name in a phone book.

\`\`\`bash
$ dig +short api.rocketpizza.com
203.0.113.10
\`\`\`

**Real-world problem:** Maya moves the site to a new server and updates DNS, but some customers still reach the old one for hours. Why? DNS answers are **cached** (remembered) for a set time called the **TTL**. Lesson: lower the TTL a day before you move anything.

## Step 2 · IP address and port: street address and flat number

- The **IP address** is like the building's street address: \`203.0.113.10\`.
- The **port** is like the flat number inside the building. Websites use port **443** for HTTPS (secure) and **80** for plain HTTP.

On the server, Maya can see which "flats" are open:

\`\`\`bash
$ sudo ss -tlnp
LISTEN  0.0.0.0:443   users:(("nginx"))
LISTEN  127.0.0.1:5432 users:(("postgres"))
\`\`\`

Notice the database listens on \`127.0.0.1\`. That means "only this machine". Nobody on the internet can reach it, which is exactly what you want.

## Step 3 · TCP: a phone call before talking

Before sending data, your phone and the server do a quick "handshake", like a phone call:

1. Your phone: "Hello, can you hear me?" (SYN)
2. Server: "Yes, can you hear me?" (SYN-ACK)
3. Your phone: "Yes!" (ACK)

Now they can talk reliably. If anything gets lost on the way, TCP sends it again.

[[diagram:plain-tcp-handshake]]

## Step 4 · HTTPS: a sealed envelope

Your order includes your address and card details, so it must be private. **HTTPS** (TLS) seals the message in an envelope only the server can open. The padlock in your browser means:

- You're really talking to rocketpizza.com (the server showed a valid **certificate**).
- Nobody in between, like on café Wi-Fi, can read or change the message.

**Real-world problem:** certificates expire. If nobody renews them, every customer sees a scary warning and orders drop to zero. DevOps teams automate renewal (for example with Let's Encrypt) and set an alarm 14 days before expiry.

## Step 5 · Load balancer: the host at the door

Rocket Pizza runs **three** copies of its app on three servers, so one crash doesn't take the site down. The **load balancer** stands at the front door and sends each customer to a free table:

\`\`\`
              ┌──> app server 1
you ──> LB ───┼──> app server 2
              └──> app server 3   (if this one dies, the LB stops sending people there)
\`\`\`

It also checks every few seconds that each server is healthy. That check is called a **health check**.

## Step 6 · Firewall: the bouncer with a guest list

A **firewall** only lets in traffic that's on the list. Rocket Pizza's rules, simply put:

| Who | Can reach | Why |
|-----|-----------|-----|
| Anyone on the internet | Load balancer, port 443 | So customers can order |
| Load balancer | App servers, port 8080 | To pass orders on |
| App servers | Database, port 5432 | To save orders |
| Everyone else | Nothing | Safe by default |

[[diagram:plain-net-zones]]

## Step 7 · The app and the database

Finally the app checks your order, saves it in the **database** and sends it to the kitchen screen. The whole trip took about 200 milliseconds.

## When It Breaks: A Real Troubleshooting Story

Friday, 7 p.m. Customers say: "The app just spins." Maya checks one layer at a time, from the outside in:

\`\`\`bash
dig +short api.rocketpizza.com          # 1. Does the name resolve? Yes.
curl -sv https://api.rocketpizza.com/health   # 2. Does the site answer? "Connection timed out"
nc -zv 203.0.113.10 443                 # 3. Is the port reachable? No, timed out.
\`\`\`

"Timed out" (instead of "refused") means something is **silently dropping** the traffic. That's usually a firewall. Sure enough, a firewall change made an hour earlier had removed port 443. She puts the rule back and orders flow again.

[[diagram:plain-outside-in]]

| Error message | What it usually means |
|---------------|----------------------|
| Could not resolve host | DNS problem: the name doesn't turn into an address |
| Connection refused | You reached the server, but nothing listens on that port |
| Connection timed out | A firewall or network route is dropping the traffic |
| Certificate has expired | The HTTPS certificate wasn't renewed |
| 502 Bad Gateway | The load balancer is up, but the app behind it isn't answering |

## Bonus: Subnets in One Minute

Inside the cloud, Rocket Pizza's servers live on private networks called **subnets**. \`10.0.1.0/24\` looks scary, but it just means "a street with 256 house numbers, from 10.0.1.0 to 10.0.1.255". A smaller number after the slash means a bigger street: a \`/16\` has 65,536 addresses.

They use two streets: a **public** one for the load balancer, and a **private** one for the app and database, with no direct internet access.

## Key Takeaways

- An order travels: **DNS → IP and port → TCP → HTTPS → load balancer → firewall → app → database**.
- When something breaks, check **one layer at a time**, from the outside in.
- "Refused" and "timed out" mean very different things. Learn to read the error.

Practise all of this for real in the [Packet Hunt networking lab](/labs/linux-net).`,
};

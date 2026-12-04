# Munchies Voting

Munchies Voting is a web app for organizing employee voting across store locations. It brings employee records, voting invitations, results, and winner announcements into one dashboard.

## Why I built it

I built Munchies Voting to bring employee voting across store locations into one workflow. CSV import lets organizers bring in an existing employee list, and the results report shows participation and vote totals by store. I built the frontend and backend independently.

## Results preview

![Voting report showing participation and results by nominee](docs/images/munchies-voting-results.png)

The report shows a demonstration vote with fictional employees and ballots.

## What the app supports

- Manage store locations and employee records, with CSV import and export.
- Create voting rounds and share invitation links with employees.
- View voting reports, publish official winners, and browse past results.

## Technology

- **Frontend:** React, Ant Design, React Router
- **Backend:** Node.js, Express, MongoDB with Mongoose
- **Email:** Nodemailer

## Run locally

Install Node.js and npm, and start a local MongoDB instance or use a development database. Open two terminals in the repository root.

In the first terminal, create `server/.env` with your own local values:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/munchies-voting
JWT_SECRET=replace-with-a-generated-local-secret
PORT=5000
CLIENT_BASE_URL=http://localhost:3000
```

Then start the API:

```sh
cd server
npm ci
npm start
```

In the second terminal, start the frontend:

```sh
cd client
npm install
npm start
```

Open `http://localhost:3000`. Register a test account and use sample locations and employees to try the voting workflow.

For invitation and winner emails, configure an SMTP test account in `server/.env` with `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, and `EMAIL_FROM`. Keep local credentials out of Git.

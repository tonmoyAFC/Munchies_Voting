// routes/voteRoutes.js
const express = require("express");
const router = express.Router();

const {
  createVote,
  updateVote,
  deleteVote,
  getVotes,
  getVoteVoters,
  getVoteReport,
  getVoteWinners,
  announceWinner,
  getOfficialWinners,
  getWinnersHistory,
  checkEmployeeEligibility,
  castVote,
  sendVoteInvites,
  getInviteDetails,
  castVoteWithInvite,
  sendWinnerSummaryToNominees,
} = require("../controllers/voteController"); // make sure this path matches your file name

// 🔹 Global winners history – must be BEFORE any `/:id` routes
router.get("/winners/history", getWinnersHistory);

// 🔹 List & create votes
router.get("/", getVotes);
router.post("/", createVote);

// 🔹 Per-vote reporting & winners
router.get("/:id/voters", getVoteVoters);
router.get("/:id/report", getVoteReport);
router.get("/:id/winners", getVoteWinners);
router.get("/:id/official-winners", getOfficialWinners);
router.post("/:id/announce-winner", announceWinner);

// 🔹 Normal voting (with employee ID on form)
router.post("/:id/check-employee", checkEmployeeEligibility);
router.post("/:id/cast", castVote);

// 🔹 Invite-based voting
router.post("/:id/send-invites", sendVoteInvites);
router.get("/:id/invite/:token", getInviteDetails);
router.post("/:id/invite/:token/cast", castVoteWithInvite);

// 🔹 Email nominees with winner summary (new)
router.post(
  "/:id/notify-nominees-winners",
  sendWinnerSummaryToNominees
);

// 🔹 Update & delete
router.put("/:id", updateVote);
router.delete("/:id", deleteVote);

module.exports = router;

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
} = require("../controllers/voteController");

// Core vote CRUD
router.post("/", createVote);
router.get("/", getVotes);
router.put("/:id", updateVote);
router.delete("/:id", deleteVote);

// Per-vote details
router.get("/:id/voters", getVoteVoters);
router.get("/:id/report", getVoteReport);
router.get("/:id/winners", getVoteWinners);
router.post("/:id/announce-winner", announceWinner);
router.get("/:id/official-winners", getOfficialWinners);

// Winners history
router.get("/winners/history", getWinnersHistory);

// Public / employee voting
router.post("/:id/check-employee", checkEmployeeEligibility);
router.post("/:id/cast", castVote);

// Invite-based routes
router.post("/:id/send-invites", sendVoteInvites);
router.get("/:id/invite/:token", getInviteDetails);
router.post("/:id/invite/:token/cast", castVoteWithInvite);

module.exports = router;

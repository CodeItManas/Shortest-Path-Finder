const express = require('express');
const router = express.Router();
const {
  createSession,
  getSessions,
  getSessionById,
  deleteSession,
} = require('../controllers/sessionController');

router.route('/')
  .post(createSession)
  .get(getSessions);

router.route('/:id')
  .get(getSessionById)
  .delete(deleteSession);

module.exports = router;

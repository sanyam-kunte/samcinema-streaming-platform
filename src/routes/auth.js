const express = require('express');
const { z } = require('zod');
const router = express.Router();
const authController = require('../controllers/authController');
const { authRequired } = require('../middleware/auth');
const { asyncHandler } = require('../utils/errors');
const { validate } = require('../utils/validate');

const registerSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  username: z.string().trim().min(3, 'Username must be at least 3 characters').max(32, 'Username max 32 characters').regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, _, ., -'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  displayName: z.string().trim().max(60).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().optional(),
  username: z.string().trim().optional(),
  login: z.string().trim().optional(),
  password: z.string().min(1, 'Password is required'),
});

const profileSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/).optional(),
  displayName: z.string().trim().max(60).optional().nullable(),
  bio: z.string().trim().max(300).optional().nullable(),
  avatarUrl: z.string().trim().max(500).optional().nullable(),
});

const passwordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(128),
});

const googleTokenSchema = z.object({
  idToken: z.string().min(10, 'Google ID token is required'),
});

router.get('/api/auth/providers', authController.getProviders);
router.get('/api/auth/google', authController.googleStart);
router.get('/api/auth/google/callback', asyncHandler(authController.googleCallback));
router.post('/api/auth/google/token', validate({ body: googleTokenSchema }), asyncHandler(authController.googleTokenLogin));

router.post('/api/auth/register', validate({ body: registerSchema }), asyncHandler(authController.register));
router.post('/api/auth/login', validate({ body: loginSchema }), asyncHandler(authController.login));
router.post('/api/auth/logout', authController.logout);
router.get('/api/auth/me', authRequired, asyncHandler(authController.me));
router.put('/api/auth/profile', authRequired, validate({ body: profileSchema }), asyncHandler(authController.updateProfile));
router.put('/api/auth/password', authRequired, validate({ body: passwordSchema }), asyncHandler(authController.changePassword));

module.exports = router;

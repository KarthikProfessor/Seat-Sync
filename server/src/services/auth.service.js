const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/pool');
const config = require('../config');
const AppError = require('../utils/AppError');

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

async function register({ name, email, password }) {
  const hash = await bcrypt.hash(password, 10);
  try {
    const { rows } = await db.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING *',
      [name, email.toLowerCase(), hash],
    );
    return { user: publicUser(rows[0]), token: signToken(rows[0]) };
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'Email is already registered', 'EMAIL_TAKEN');
    throw err;
  }
}

async function login({ email, password }) {
  const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new AppError(401, 'Invalid email or password');
  }
  return { user: publicUser(user), token: signToken(user) };
}

async function getUser(id) {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [id]);
  if (!rows[0]) throw new AppError(404, 'User not found');
  return publicUser(rows[0]);
}

module.exports = { register, login, getUser };

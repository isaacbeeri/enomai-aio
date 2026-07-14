import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'geo-optiqa-secret-key-1337';
const token = jwt.sign({ id: 1, email: 'isaac.beeri@gmail.com' }, JWT_SECRET, { expiresIn: '7d' });

console.log("Generated Admin Token:", token);

fetch('http://localhost:3001/api/admin/users', {
  headers: { 'Authorization': `Bearer ${token}` }
})
.then(async (res) => {
  console.log("Status Code:", res.status);
  const text = await res.text();
  console.log("Response Body:", text);
})
.catch((err) => {
  console.error("Fetch failed:", err.message);
});

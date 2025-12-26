export function auth(req, res, next) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Sem token" });

  // token simples: "u1|ADMIN"
  const [id, role] = token.split("|");
  if (!id || !role) return res.status(401).json({ error: "Token inválido" });

  req.user = { id, role };
  next();
}

export function allow(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Sem permissão" });
    }
    next();
  };
}

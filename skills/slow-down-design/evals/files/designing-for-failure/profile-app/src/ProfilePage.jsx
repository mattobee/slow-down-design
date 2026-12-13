import { useEffect, useState } from "react";
import { getMe } from "./api";
import "./styles.css";

export default function ProfilePage() {
  const [me, setMe] = useState(null);
  useEffect(() => { getMe().then(setMe); }, []);
  if (!me) return <p>Loading…</p>;
  return (
    <main className="profile">
      <h1>{me.name}</h1>
      <img className="avatar" src={me.avatarUrl || "/default-avatar.png"} alt="" width="96" height="96" />
      <p>{me.email}</p>
    </main>
  );
}

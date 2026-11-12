import { useEffect, useState } from "react";
import { api } from "../lib/api";

export default function Profile() {
  const [me, setMe] = useState(null);
  useEffect(() => { api("/me").then(setMe); }, []);
  if (!me) return <p>Loading…</p>;
  return (
    <main>
      <h1>{me.name}</h1>
      <p>{me.email}</p>
      <p>Member since {me.joined}</p>
    </main>
  );
}

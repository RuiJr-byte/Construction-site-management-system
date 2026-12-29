import { redirect } from "next/navigation";

// The proxy already sends signed-in people to their home and others to the login.
export default function Home() {
  redirect("/dashboard");
}

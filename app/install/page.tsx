import { redirect } from "next/navigation";

export const metadata = {
  title: "Hudl installers",
  description: "Your personal Admin and Lite NDASign install links.",
};

/** Old public URL — send people into the console Installers page (personalized). */
export default function InstallRedirectPage() {
  redirect("/installers");
}

import { adminDemo } from "../services/admin-demo.ts";
import AdminPage from "./AdminPage.tsx";

/** A page of its own, so the sample data is only downloaded by who opens it. */
export default function DemoPage() {
    return <AdminPage demo={adminDemo} />;
}

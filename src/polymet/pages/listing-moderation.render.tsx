import { BrowserRouter } from "react-router-dom";
import { AdminLayout } from "@/polymet/layouts/admin-layout";
import ListingModerationPage from "@/polymet/pages/listing-moderation";

export default function ListingModerationRender() {
  return (
    <BrowserRouter>
      <AdminLayout>
        <ListingModerationPage />
      </AdminLayout>
    </BrowserRouter>
  );
}

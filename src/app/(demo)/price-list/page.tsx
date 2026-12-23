import type { Metadata } from "next";
import { PriceList } from "@/components/price-list";
import { priceList } from "@/lib/store";

export const metadata: Metadata = { title: "Price list" };

export default async function PriceListPage() {
  return <PriceList items={await priceList()} />;
}

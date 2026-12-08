import { Deco, DishCard, SectionTitle, useSite } from '../ui';
import { menuDisplayOrder } from '../lib';

// Trang Thực đơn (Paul, 08/12/2026): bỏ chia nhóm — một danh sách duy nhất,
// món còn hàng lên trước, xếp theo lượng bán chạy nhất; Bánh Ướt nằm ngay sau
// Bánh cuốn. Thứ tự do menuDisplayOrder (lib.js) quyết định.
export default function Menu() {
  const { t, dishes } = useSite();
  const items = menuDisplayOrder(dishes);

  return (
    <>
      <header className="relative overflow-hidden bg-mist">
        <Deco name="sprig" className="left-[6%] top-6 w-24 opacity-50 sm:w-36" />
        <Deco name="basil" className="-right-6 bottom-0 w-32 opacity-40 sm:right-[10%] sm:w-44" />
        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <SectionTitle as="h1" title={t.menuTitle} text={t.menuIntro} />
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <section className="pt-16">
          <div className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((d) => (
              <DishCard key={d.slug} dish={d} />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

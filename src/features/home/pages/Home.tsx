import { FC, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "../../../services/apiClient.js";
import ProductList from "../../../components/ProductList";
import { API_ENDPOINTS } from "../../../api";

interface Product {
  _id: string;
  id?: string;

  title: string;
  name?: string;

  price?: number | string;
  qty?: number | string;

  thumbnail?: string;
  images?: string[];

  rating?: number;
  discountPercentage?: number;

  category?: string;
  categoryId?: string;
  type?: string;

  code?: string;
  productCode?: string;
  brand?: string;

  variants?: any[];

  // Số lượng đã bán
  soldQty?: number | string;
  soldCount?: number | string;

  // Doanh thu
  revenue?: number | string;
}

interface Category {
  _id: string;
  name: string;
  type: string;
  description?: string;
  thumbnail?: string;
  image?: string;
}

interface CategoryGroup {
  type: string;
  title: string;
  description: string;
  fallbackImage: string;
}

const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    type: "1",
    title: "Phụ tùng xe đạp",
    description: "Các loại phụ tùng, linh kiện và phụ kiện dành cho xe đạp.",
    fallbackImage: "/images/categories/phu-tung-xe-dap.png",
  },
  {
    type: "2",
    title: "Phụ tùng xe điện",
    description: "Motor, controller, tay ga, bánh xe và linh kiện điện xe.",
    fallbackImage: "/images/categories/phu-tung-xe-dien.png",
  },
  {
    type: "3",
    title: "Phụ tùng xe ba gác",
    description: "Bạc đạn, chữ thập, cầu, phanh và phụ tùng xe ba gác.",
    fallbackImage: "/images/categories/phu-tung-xe-ba-gac.png",
  },
];

const getImageUrl = (
  image?: string,
  fallback = "/images/categories/default.jpg",
) => {
  if (!image) return fallback;

  const value = String(image).trim();

  if (!value) return fallback;

  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("data:image")
  ) {
    return value;
  }

  if (value.startsWith("/")) {
    return value;
  }

  return `/images/${value}`;
};

const getCategoryImage = (
  category: Category,
  group: CategoryGroup,
  products: Product[],
) => {
  if (category.thumbnail) {
    return getImageUrl(category.thumbnail, group.fallbackImage);
  }

  if (category.image) {
    return getImageUrl(category.image, group.fallbackImage);
  }

  const categoryProducts = products.filter((product) => {
    return (
      String(product.categoryId) === String(category._id) ||
      String(product.category) === String(category._id)
    );
  });

  const firstProduct = categoryProducts.find((product) => product.thumbnail);

  if (firstProduct?.thumbnail) {
    return getImageUrl(firstProduct.thumbnail, group.fallbackImage);
  }

  return group.fallbackImage;
};

const Home: FC = () => {
  const [products, setProducts] = useState<Product[]>([]);

  const [categories, setCategories] = useState<Category[]>([]);

  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);

  const [loadingProducts, setLoadingProducts] = useState(true);

  const [loadingCategories, setLoadingCategories] = useState(true);

  const [loadingFeaturedProducts, setLoadingFeaturedProducts] = useState(true);

  // =========================================================
  // LOAD PRODUCTS
  // =========================================================

  useEffect(() => {
    const loadProducts = async () => {
      try {
        setLoadingProducts(true);

        const response = await axios.get(API_ENDPOINTS.PRODUCTS, {
          params: {
            type: "all",
            limit: 200,
          },
        });

        const data = response.data;

        const productList = Array.isArray(data?.products)
          ? data.products
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data)
              ? data
              : [];

        setProducts(productList);
      } catch (error) {
        console.error("❌ Lỗi tải sản phẩm:", error);

        setProducts([]);
      } finally {
        setLoadingProducts(false);
      }
    };

    loadProducts();
  }, []);

  // =========================================================
  // LOAD SẢN PHẨM BÁN CHẠY
  //
  // GET /products/top-selling?limit=30
  //
  // Backend đã sort theo soldQty
  // =========================================================

  useEffect(() => {
    const loadTopSellingProducts = async () => {
      try {
        setLoadingFeaturedProducts(true);

        const response = await axios.get(
          `${API_ENDPOINTS.PRODUCTS}/top-selling`,
          {
            params: {
              limit: 30,
            },
          },
        );

        const data = response.data;

        const productList = Array.isArray(data?.products)
          ? data.products
          : Array.isArray(data?.data)
            ? data.data
            : Array.isArray(data)
              ? data
              : [];

        const normalizedProducts: Product[] = productList.map(
          (product: Product) => ({
            ...product,

            soldQty: Number(product.soldQty ?? product.soldCount ?? 0),

            soldCount: Number(product.soldQty ?? product.soldCount ?? 0),

            revenue: Number(product.revenue || 0),
          }),
        );

        setFeaturedProducts(normalizedProducts);
      } catch (error) {
        console.error("❌ Lỗi tải sản phẩm bán chạy:", error);

        setFeaturedProducts([]);
      } finally {
        setLoadingFeaturedProducts(false);
      }
    };

    loadTopSellingProducts();
  }, []);

  // =========================================================
  // LOAD CATEGORIES
  // =========================================================

  useEffect(() => {
    const loadCategories = async () => {
      try {
        setLoadingCategories(true);

        const response = await axios.get(API_ENDPOINTS.PRODUCTS_CATEGORIES);

        const data = response.data;

        const categoryList = Array.isArray(data?.categorys)
          ? data.categorys
          : Array.isArray(data?.categories)
            ? data.categories
            : Array.isArray(data?.data)
              ? data.data
              : Array.isArray(data)
                ? data
                : [];

        setCategories(categoryList);
      } catch (error) {
        console.error("❌ Lỗi tải danh mục:", error);

        setCategories([]);
      } finally {
        setLoadingCategories(false);
      }
    };

    loadCategories();
  }, []);

  // =========================================================
  // PRODUCT MỚI
  // =========================================================

  const newestProducts = useMemo(() => {
    return products.slice(0, 10);
  }, [products]);

  // =========================================================
  // PRODUCT THEO TYPE
  // =========================================================

  const getProductsByType = (type: string) => {
    return products
      .filter((product) => String(product.type) === String(type))
      .slice(0, 10);
  };

  // =========================================================
  // CATEGORY THEO TYPE
  // =========================================================

  const getCategoriesByType = (type: string) => {
    return categories.filter(
      (category) => String(category.type) === String(type),
    );
  };

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950">
      {/* =====================================================
          HERO
      ===================================================== */}

      <section className="relative overflow-hidden bg-slate-950">
        <div className="absolute inset-0">
          <img
            src="/images/home/banner.jpg"
            alt="Nhật Khang Bike"
            className="h-full w-full object-cover opacity-40"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />

          <div className="absolute inset-0 bg-gradient-to-r from-black via-black/80 to-black/30" />
        </div>

        <div className="relative container mx-auto px-4">
          <div className="flex min-h-[520px] items-center py-16 md:min-h-[600px]">
            <div className="max-w-3xl">
              <div className="mb-5 inline-flex items-center rounded-full border border-white/20 bg-white/10 px-4 py-2 backdrop-blur">
                <span className="mr-2 h-2 w-2 rounded-full bg-blue-500" />

                <span className="text-sm font-medium text-white">
                  NHẬT KHANG BIKE
                </span>
              </div>

              <h1 className="text-4xl font-black leading-tight text-white sm:text-5xl md:text-6xl lg:text-7xl">
                Phụ tùng xe
                <span className="block text-blue-500">chất lượng</span>
              </h1>

              <p className="mt-6 max-w-2xl text-base leading-7 text-gray-300 md:text-lg">
                Chuyên phụ tùng xe đạp, xe điện và xe ba gác. Nhiều mẫu mã, dễ
                tìm kiếm, hỗ trợ tư vấn đúng loại phụ tùng cho nhu cầu của bạn.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/products"
                  className="rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:bg-blue-700"
                  onClick={() => {
                    window.scrollTo({
                      top: 0,
                      behavior: "instant",
                    });
                  }}
                >
                  Xem sản phẩm
                </Link>

                <Link
                  to="/categories"
                  className="rounded-xl border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  onClick={() => {
                    window.scrollTo({
                      top: 0,
                      behavior: "instant",
                    });
                  }}
                >
                  Xem danh mục
                </Link>
              </div>

              <div className="mt-10 flex flex-wrap gap-8">
                <div>
                  <p className="text-2xl font-bold text-white">
                    {products.length}+
                  </p>

                  <p className="mt-1 text-sm text-gray-400">Sản phẩm</p>
                </div>

                <div>
                  <p className="text-2xl font-bold text-white">3</p>

                  <p className="mt-1 text-sm text-gray-400">Nhóm phụ tùng</p>
                </div>

                <div>
                  <p className="text-2xl font-bold text-white">NK</p>

                  <p className="mt-1 text-sm text-gray-400">Nhật Khang Bike</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================
    CATEGORY BANNER
===================================================== */}

      <section className="container mx-auto px-4 py-14 md:py-20">
        {/* Header */}
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
              Danh mục
            </p>

            <h2 className="mt-2 text-2xl font-bold text-gray-900 dark:text-white md:text-3xl">
              Tìm đúng phụ tùng
            </h2>

            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Chọn nhóm xe bạn đang cần tìm phụ tùng.
            </p>
          </div>

          <Link
            to="/categories"
            className="hidden text-sm font-semibold text-blue-600 hover:text-blue-700 sm:block"
            onClick={() => {
              window.scrollTo({
                top: 0,
                behavior: "instant",
              });
            }}
          >
            Xem tất cả →
          </Link>
        </div>

        {/* Category banners */}
        {loadingCategories ? (
          <div className="grid grid-cols-1 gap-6">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="
            aspect-[16/6]
            w-full
            animate-pulse
            rounded-3xl
            bg-gray-100
            dark:bg-slate-800
          "
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6">
            {CATEGORY_GROUPS.map((group) => {
              const groupCategories = getCategoriesByType(group.type);

              return (
                <Link
                  key={group.type}
                  to={`/categories?type=${group.type}`}
                  className="
              group
              relative
              block
              overflow-hidden
              rounded-3xl
              bg-white
              shadow-sm
              ring-1
              ring-gray-100
              transition-all
              duration-500
              hover:-translate-y-1
              hover:shadow-xl
              dark:bg-slate-900
              dark:ring-slate-800
            "
                  onClick={() => {
                    window.scrollTo({
                      top: 0,
                      behavior: "instant",
                    });
                  }}
                >
                  {/* ===============================
                BANNER IMAGE
            =============================== */}

                  <div className="relative w-full overflow-hidden">
                    <img
                      src={group.fallbackImage}
                      alt={group.title}
                      className="
                  block
                  h-auto
                  w-full
                  object-contain
                  transition-transform
                  duration-700
                  group-hover:scale-[1.02]
                "
                      onError={(event) => {
                        event.currentTarget.src =
                          "/images/categories/default.jpg";
                      }}
                    />

                    {/* Overlay rất nhẹ */}
                    <div
                      className="
                  pointer-events-none
                  absolute
                  inset-0
                  bg-gradient-to-r
                  from-black/10
                  via-transparent
                  to-black/10
                  opacity-60
                "
                    />

                    {/* Tên nhóm trên ảnh */}
                    <div
                      className="
                  absolute
                  bottom-0
                  left-0
                  right-0
                  bg-gradient-to-t
                  from-black/70
                  via-black/20
                  to-transparent
                  px-5
                  pb-5
                  pt-14
                  md:px-7
                  md:pb-7
                "
                    >
                      <h3 className="text-xl font-bold text-white drop-shadow md:text-2xl">
                        {group.title}
                      </h3>

                      <p className="mt-1 text-sm text-white/80">
                        {groupCategories.length} danh mục phụ tùng
                      </p>
                    </div>
                  </div>

                  {/* ===============================
                BOTTOM ACTION
            =============================== */}

                  <div
                    className="
                flex
                items-center
                justify-between
                border-t
                border-gray-100
                px-5
                py-4
                dark:border-slate-800
                md:px-7
                md:py-5
              "
                  >
                    <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
                      Xem phụ tùng
                    </span>

                    <div
                      className="
                  flex
                  h-10
                  w-10
                  shrink-0
                  items-center
                  justify-center
                  rounded-full
                  bg-gray-100
                  text-lg
                  text-gray-700
                  transition-all
                  duration-300
                  group-hover:bg-blue-600
                  group-hover:text-white
                  dark:bg-slate-800
                  dark:text-gray-200
                "
                    >
                      →
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* Mobile */}
        {!loadingCategories && (
          <div className="mt-6 text-center sm:hidden">
            <Link
              to="/categories"
              className="text-sm font-semibold text-blue-600 hover:text-blue-700"
              onClick={() => {
                window.scrollTo({
                  top: 0,
                  behavior: "instant",
                });
              }}
            >
              Xem tất cả danh mục →
            </Link>
          </div>
        )}
      </section>

      {/* =====================================================
          SẢN PHẨM MỚI
      ===================================================== */}

      {!loadingProducts && newestProducts.length > 0 && (
        <section className="bg-gray-50 py-14 dark:bg-slate-900 md:py-20">
          <div className="container mx-auto px-4">
            <ProductList
              title="Sản phẩm mới"
              products={newestProducts}
              isSlide
              type="all"
            />

            <div className="mt-8 text-center">
              <Link
                to="/products"
                className="inline-flex rounded-xl border border-gray-300 bg-white px-6 py-3 text-sm font-semibold text-gray-700 transition hover:border-blue-600 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-gray-200"
              >
                Xem tất cả sản phẩm
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================
          SẢN PHẨM BÁN CHẠY NHẤT
      ===================================================== */}

      {!loadingFeaturedProducts && featuredProducts.length > 0 && (
        <section className="container mx-auto px-4 py-14 md:py-20">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
                Sản phẩm được mua nhiều nhất
              </p>
            </div>

            <span className="text-xs text-gray-400">
              Top {featuredProducts.length}
            </span>
          </div>

          <ProductList
            title="Sản phẩm bán chạy nhất"
            products={featuredProducts}
            isSlide
            type="all"
          />
        </section>
      )}

      {/* =====================================================
          LOADING SẢN PHẨM BÁN CHẠY
      ===================================================== */}

      {loadingFeaturedProducts && (
        <section className="container mx-auto px-4 py-14 md:py-20">
          <div className="mb-6">
            <div className="h-7 w-64 animate-pulse rounded bg-gray-200 dark:bg-slate-800" />
          </div>

          <div className="flex gap-4 overflow-hidden">
            {[1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="min-w-[220px] animate-pulse rounded-2xl bg-gray-100 dark:bg-slate-800"
              >
                <div className="h-52 rounded-t-2xl bg-gray-200 dark:bg-slate-700" />

                <div className="space-y-3 p-4">
                  <div className="h-4 rounded bg-gray-200 dark:bg-slate-700" />

                  <div className="h-4 w-2/3 rounded bg-gray-200 dark:bg-slate-700" />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =====================================================
          KHÔNG CÓ SẢN PHẨM BÁN CHẠY
      ===================================================== */}

      {!loadingFeaturedProducts &&
        !loadingProducts &&
        featuredProducts.length === 0 && (
          <section className="container mx-auto px-4 py-14 md:py-20">
            <ProductList
              title="Sản phẩm nổi bật"
              products={products.slice(0, 10)}
              isSlide
              type="all"
            />
          </section>
        )}

      {/* =====================================================
          NHÓM SẢN PHẨM
      ===================================================== */}

      {!loadingProducts &&
        CATEGORY_GROUPS.map((group) => {
          const groupProducts = getProductsByType(group.type);

          if (groupProducts.length === 0) {
            return null;
          }

          return (
            <section
              key={group.type}
              className="border-t border-gray-100 bg-gray-50 py-14 dark:border-slate-800 dark:bg-slate-900 md:py-20"
            >
              <div className="container mx-auto px-4">
                <ProductList
                  title={group.title}
                  products={groupProducts}
                  isSlide
                  type={group.type}
                />
              </div>
            </section>
          );
        })}

      {/* =====================================================
          WHY CHOOSE US
      ===================================================== */}

      <section className="container mx-auto px-4 py-14 md:py-20">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
            Nhật Khang Bike
          </p>

          <h2 className="mt-2 text-2xl font-bold text-gray-900 dark:text-white md:text-3xl">
            Vì sao chọn Nhật Khang Bike?
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: "✓",
              title: "Nhiều loại phụ tùng",
              description: "Danh mục đa dạng cho xe đạp, xe điện và xe ba gác.",
            },
            {
              icon: "▣",
              title: "Hàng sẵn kho",
              description:
                "Dễ dàng kiểm tra sản phẩm và số lượng trước khi đặt.",
            },
            {
              icon: "⚙",
              title: "Tư vấn đúng phụ tùng",
              description: "Hỗ trợ tìm đúng loại phụ tùng theo nhu cầu.",
            },
            {
              icon: "→",
              title: "Giao hàng",
              description: "Hỗ trợ đóng hàng và giao phụ tùng đến khách hàng.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-gray-200 bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg dark:border-slate-700 dark:bg-slate-800"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-xl font-bold text-blue-600 dark:bg-slate-700">
                {item.icon}
              </div>

              <h3 className="mt-5 text-lg font-bold text-gray-900 dark:text-white">
                {item.title}
              </h3>

              <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================
          CTA
      ===================================================== */}

      <section className="container mx-auto px-4 pb-14 md:pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-blue-600 px-6 py-12 md:px-12 md:py-16">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10" />

          <div className="absolute -bottom-32 right-20 h-72 w-72 rounded-full bg-white/10" />

          <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-widest text-blue-100">
                Cần tìm phụ tùng?
              </p>

              <h2 className="mt-3 text-3xl font-bold text-white md:text-4xl">
                Đã chạy phải chất
              </h2>

              <p className="mt-3 text-sm leading-6 text-blue-100 md:text-base">
                Khám phá danh mục phụ tùng của Nhật Khang Bike và tìm sản phẩm
                phù hợp với xe của bạn.
              </p>
            </div>

            <Link
              to="/products"
              className="shrink-0 rounded-xl bg-white px-7 py-3.5 text-sm font-bold text-blue-600 shadow-lg transition hover:bg-gray-100"
              onClick={() => {
                window.scrollTo({
                  top: 0,
                  behavior: "instant",
                });
              }}
            >
              Xem sản phẩm
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;

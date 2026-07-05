/** @type {import('next').NextConfig} */
const nextConfig = {
  // R3F / drei は ESM 配布のため保険で transpile 対象にする
  transpilePackages: ["three", "@react-three/fiber", "@react-three/drei"],
};

export default nextConfig;

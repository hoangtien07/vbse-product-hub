const apiOrigin = URL.parse(process.env.PRODUCT_API_ORIGIN ?? '');

if (!apiOrigin || apiOrigin.protocol !== 'https:' || apiOrigin.href !== apiOrigin.origin + '/') {
  throw new Error('PRODUCT_API_ORIGIN phải là URL gốc HTTPS của backend Product Hub.');
}

export const config = {
  framework: null,
  outputDirectory: 'site',
  rewrites: [
    {
      source: '/api/:path*',
      destination: `${apiOrigin.origin}/api/:path*`,
    },
  ],
};

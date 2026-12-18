export default {
  transpilePackages: ['@scanbite/contracts'],
  ...(process.env.SCANBITE_STATIC_EXPORT === 'true' ? { output: 'export' } : {}),
};

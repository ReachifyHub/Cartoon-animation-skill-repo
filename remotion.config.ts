import { Config } from "@remotion/cli/config";

Config.overrideWebpackConfig((currentConfiguration) => {
  return {
    ...currentConfiguration,
    experiments: {
      ...currentConfiguration.experiments,
      lazyCompilation: false,
    },
  };
});

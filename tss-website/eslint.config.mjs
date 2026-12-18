// eslint-config-next 16 ships flat configs. It used to be loaded through
// @eslint/eslintrc's FlatCompat, which can't read them (config validation
// crashed on a circular structure), so lint never ran at all.
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  {
    ignores: [".next/**", "out/**", "build/**", "dist/**", "node_modules/**", "next-env.d.ts"],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    // Same globs eslint-config-next registers its plugins for - an override
    // without `files` would also hit e.g. *.cjs, where those plugins don't exist.
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      'react/no-unescaped-entities': 'off',
      '@next/next/no-img-element': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'react-hooks/exhaustive-deps': 'off',
      'import/no-unresolved': 'off',
      'import/named': 'off',
      'import/default': 'off',
      'import/namespace': 'off',
      'import/no-absolute-path': 'off',
      'import/no-dynamic-require': 'off',
      'import/no-self-import': 'off',
      'import/no-cycle': 'off',
      'import/no-useless-path-segments': 'off',
      // React Compiler rules (eslint-plugin-react-hooks). All of them are
      // errors. set-state-in-effect can't follow an await inside a
      // component-level async function that has try/catch or branches, so
      // write data fetching as an async IIFE inside the effect with an
      // `ignore` flag in its cleanup, and refetch from handlers by bumping a
      // useReducer counter in the effect's deps (see src/app/[lang]/dev/games).
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/purity': 'error',
    },
  },
];

export default eslintConfig;

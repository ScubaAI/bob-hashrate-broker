/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        './src/app/**/*.{ts,tsx}',
        './src/components/**/*.{ts,tsx}',
    ],
    theme: {
        extend: {
            // TODO: extend color palette with brand colors
            // TODO: add custom fonts
            // TODO: add custom spacing/sizing tokens
        },
    },
    plugins: [
        // TODO: add @tailwindcss/forms, @tailwindcss/typography as needed
    ],
};

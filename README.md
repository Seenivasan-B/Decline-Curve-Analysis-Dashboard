# Decline Curve Analysis Dashboard

## What is Decline Curve Analysis (DCA)?
Decline curve analysis (DCA) is a fundamental reservoir engineering technique used to analyze declining production rates and forecast the future performance of oil and gas wells. By fitting a mathematical model to historical production data and assuming this trend will continue, engineers can predict future production, estimate the remaining life of a well, and calculate the Estimated Ultimate Recovery (EUR).

## Types of Decline Curves
The most common models used in DCA are the Arps decline equations, which are categorized into three types based on the "b-factor" (decline exponent):

1. **Exponential Decline (b = 0):** The fractional decline rate is constant over time. This is typically observed in boundary-dominated flow in conventional reservoirs (e.g., strong water drive or highly permeable reservoirs).
2. **Harmonic Decline (b = 1):** The decline rate is directly proportional to the production rate. This is often seen in reservoirs with gravity drainage.
3. **Hyperbolic Decline (0 < b < 1, or sometimes b > 1 for unconventional):** The decline rate slows down over time. This is the most common decline type, especially for unconventional shale wells, tight gas, and reservoirs with solution gas drive.

## How This Application Helps
This interactive dashboard simplifies the process of decline curve analysis. Instead of relying on complex spreadsheets or clunky legacy software, users can instantly visualize their production data, apply different Arps models, and see the forecast update in real-time. The application provides immediate feedback on key parameters like Initial Rate (qi), Initial Decline Rate (Di), and the b-factor, allowing for rapid sensitivity analysis and scenario planning.

## Available Functionalities
- **Data Import:** Easily upload custom production data via CSV, Excel (XLSX), or by pasting directly from the clipboard.
- **Smart Parsing:** Automatically detects and handles dates, converting them into relative time units (Days, Months, or Years) for accurate plotting.
- **Interactive Visualization:** View production history and forecasts on an interactive chart.
- **Semi-Log Plotting:** Toggle a logarithmic Y-axis to easily identify exponential decline trends (which appear as a straight line on a semi-log plot).
- **Outlier Exclusion:** Click on individual data points on the chart to exclude them from the curve-fitting algorithm, ensuring anomalies don't skew the forecast.
- **Automated Curve Fitting:** Automatically find the best-fitting parameters for the selected decline model.
- **EUR Calculation:** Automatically calculates the Estimated Ultimate Recovery based on the fitted curve and a 5-year (60-month) forecast horizon.
- **Dark/Light Mode:** Toggle between themes for optimal viewing in any environment.

## Machine Learning Model Used
To automatically fit the decline curves to the historical data, this application utilizes the **Levenberg-Marquardt algorithm**. 

The Levenberg-Marquardt algorithm is a highly robust **non-linear least squares optimization** technique. It acts as a bridge between the Gauss-Newton algorithm and the method of gradient descent. When the current parameters are far from the optimal solution, it behaves like gradient descent, ensuring steady progress. As the parameters get closer to the optimal solution, it smoothly transitions to the Gauss-Newton method, which converges very quickly. This makes it exceptionally well-suited for finding the optimal Arps parameters (qi, Di, b) that minimize the error between the theoretical decline curve and the actual production data.

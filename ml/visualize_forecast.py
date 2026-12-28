
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

# Load forecast data
df = pd.read_csv("data/7_day_forecast.csv")

df["Date"] = pd.to_datetime(df["Date"])

# Create forecast chart
plt.figure(figsize=(12, 6))

sns.lineplot(
    data=df,
    x="Date",
    y="Predicted_Units",
    hue="Product",
    marker="o"
)

plt.title("MarketMind AI - 7 Day Demand Forecast")
plt.xlabel("Forecast Date")
plt.ylabel("Predicted Units Sold")
plt.xticks(rotation=30)
plt.legend(title="Product")
plt.grid(alpha=0.3)
plt.tight_layout()

# Save chart
plt.savefig("data/demand_forecast.png")

plt.show()

# Display total predicted demand
print("\n--- TOTAL PREDICTED DEMAND ---")

summary = df.groupby("Product")["Predicted_Units"].sum()

print(summary.round(2))

print("\nForecast visualization created successfully!")
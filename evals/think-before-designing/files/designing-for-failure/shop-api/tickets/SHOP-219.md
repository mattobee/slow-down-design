# SHOP-219: Orders query is slow

## Problem

The nightly finance job reads the last day of orders. It scans the whole table and now takes 40 seconds.

## Ask

Add an index on `orders.created_at` to `schema.sql`.

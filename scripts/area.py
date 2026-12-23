"""The part of Kolkata the game covers, as overlapping shapes in longitude and latitude."""
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
CENTRE = box(88.3288, 22.5395, 88.3668, 22.5682)
AREA = unary_union([
    CENTRE,
    box(88.3660, 22.5345, 88.4060, 22.5495),  # Park Circus and the Maa flyover, to Science City
    Polygon([(88.3930, 22.5480), (88.4060, 22.5400), (88.4180, 22.5540), (88.4180, 22.5620), (88.4050, 22.5600)]),  # the Bypass, to Chingrighata
    Polygon([(88.4060, 22.5530), (88.4200, 22.5530), (88.4460, 22.5655), (88.4460, 22.5860), (88.4310, 22.5870), (88.4185, 22.5790)]),  # Salt Lake Sector V
    box(88.4440, 22.5665, 88.4875, 22.5945),  # New Town
    box(88.4590, 22.5940, 88.4810, 22.6135),  # Eco Park
])
